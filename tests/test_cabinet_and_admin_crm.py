import io
import json
from flask import g

from app.extensions import db
from app.models import (
    ConsultationMessage,
    ConsultationSession,
    ContactSubmission,
    GeneratedProject,
    KnowledgeDocument,
    Project,
)


def test_user_profile_and_password_update(app, client, make_user, login_as):
    with app.app_context():
        uid = make_user(email="client@example.com", password="old-password-123")
    login_as(client, uid)

    r = client.get("/api/user/profile")
    assert r.status_code == 200
    assert r.get_json()["profile"]["email"] == "client@example.com"

    r_upd = client.put(
        "/api/user/profile",
        json={"first_name": "გიორგი", "last_name": "ბერიძე", "phone": "+995 599 112233"},
    )
    assert r_upd.status_code == 200
    assert r_upd.get_json()["profile"]["display_name"] == "გიორგი ბერიძე"
    assert r_upd.get_json()["profile"]["username"] == "გიორგი ბერიძე"

    # /api/status must reflect the updated name immediately
    r_status = client.get("/api/status")
    assert r_status.status_code == 200
    assert r_status.get_json()["user"]["username"] == "გიორგი ბერიძე"

    # Password policy unified to minimum 8 chars
    r_short = client.put(
        "/api/user/password",
        json={"current_password": "old-password-123", "new_password": "short77"},
    )
    assert r_short.status_code == 400

    r_bad = client.put(
        "/api/user/password",
        json={"current_password": "wrong", "new_password": "new-password-456"},
    )
    assert r_bad.status_code == 400

    r_ok = client.put(
        "/api/user/password",
        json={"current_password": "old-password-123", "new_password": "new-password-456"},
    )
    assert r_ok.status_code == 200


def test_admin_cannot_delete_another_admin_and_register_auto_logs_in(app, client, make_user, login_as):
    with app.app_context():
        admin_1 = make_user(username="Admin One", email="admin1@example.com", is_admin=True)
        admin_2 = make_user(username="Admin Two", email="admin2@example.com", is_admin=True)

    login_as(client, admin_1)
    r_del = client.delete(f"/api/admin/delete-user/{admin_2}")
    assert r_del.status_code == 400

    fresh_client = app.test_client()
    r_reg = fresh_client.post(
        "/api/register",
        json={
            "first_name": "ნინო",
            "last_name": "კახიძე",
            "email": "nino.auto@example.com",
            "phone": "+995599000111",
            "password": "secure-password-8",
        },
    )
    assert r_reg.status_code == 201
    assert r_reg.get_json()["user"]["username"] == "ნინო კახიძე"
    g.pop("_login_user", None)
    r_st = fresh_client.get("/api/status")
    assert r_st.get_json()["logged_in"] is True
    assert r_st.get_json()["user"]["username"] == "ნინო კახიძე"


def test_consultation_and_generated_project_ownership_and_admin_crm(
    app, client, make_user, login_as
):
    with app.app_context():
        user_a = make_user(username="User A", email="a@example.com")
        user_b = make_user(username="User B", email="b@example.com")
        admin_id = make_user(username="Admin", email="admin@example.com", is_admin=True)

        cs = ConsultationSession(
            user_id=user_a,
            title="41-ე დადგენილება — პანდუსის დახრილობა",
            topics_json=json.dumps(["41-ე დადგენილება", "მისაწვდომობა"], ensure_ascii=False),
        )
        db.session.add(cs)
        db.session.flush()
        db.session.add(
            ConsultationMessage(
                session_id=cs.id,
                role="user",
                content="რა არის პანდუსის მაქსიმალური ქანობი?",
            )
        )
        db.session.add(
            ConsultationMessage(
                session_id=cs.id,
                role="assistant",
                content="მაქსიმალური ქანობი შეადგენს 1:12-ს.",
                citations_json=json.dumps(["№41 · მუხლი 1012"], ensure_ascii=False),
            )
        )

        gp = GeneratedProject(
            user_id=user_a,
            title="თანამედროვე ვილა შინდისში",
            brief_json=json.dumps({"ფართობი": "280 მ²", "სართული": 2}, ensure_ascii=False),
            floorplans_json=json.dumps([{"floor": 1, "area": 150}], ensure_ascii=False),
            ai_summary="ორსართულიანი მინიმალისტური სახლი.",
        )
        db.session.add(gp)
        db.session.commit()
        cs_id, gp_id = cs.id, gp.id

    # User B must not access User A's private records
    def switch_user(tc, uid):
        g.pop("_login_user", None)
        login_as(tc, uid)

    client_b = app.test_client()
    switch_user(client_b, user_b)
    assert client_b.get(f"/api/user/consultations/{cs_id}").status_code == 404
    assert client_b.delete(f"/api/user/consultations/{cs_id}").status_code == 404
    assert client_b.post(f"/api/user/generated-projects/{gp_id}/request-quote").status_code == 404
    assert client_b.get("/api/admin/overview").status_code == 403

    # User A views and submits review / quote request
    client_a = app.test_client()
    switch_user(client_a, user_a)
    r_list = client_a.get("/api/user/consultations")
    assert r_list.status_code == 200
    assert r_list.get_json()["count"] == 1

    r_rev = client_a.post(f"/api/user/consultations/{cs_id}/request-review")
    assert r_rev.status_code == 200
    assert r_rev.get_json()["consultation"]["status"] == "sent_to_architect"

    r_quote = client_a.post(f"/api/user/generated-projects/{gp_id}/request-quote")
    assert r_quote.status_code == 200
    assert r_quote.get_json()["project"]["status"] == "quote_requested"

    # Admin inspects User A CRM workspace and writes architect comment
    client_admin = app.test_client()
    switch_user(client_admin, admin_id)
    r_ov = client_admin.get("/api/admin/overview")
    assert r_ov.status_code == 200
    stats = r_ov.get_json()["stats"]
    assert stats["consultations"] == 1
    assert stats["generated_projects"] == 1
    assert stats["unread_contacts"] == 2

    r_ws = client_admin.get(f"/api/admin/user/{user_a}/workspace")
    assert r_ws.status_code == 200
    ws = r_ws.get_json()
    assert len(ws["consultations"]) == 1
    assert len(ws["consultations"][0]["messages"]) == 2
    assert len(ws["generated_projects"]) == 1

    r_note = client_admin.put(
        f"/api/admin/consultations/{cs_id}",
        json={"status": "reviewed", "architect_note": "დადასტურებულია არქიტექტორის მიერ"},
    )
    assert r_note.status_code == 200

    r_crm = client_admin.put(
        f"/api/admin/user/{user_a}/crm",
        json={"admin_note": "VIP კლიენტი", "ai_daily_limit": 15},
    )
    assert r_crm.status_code == 200
    assert r_crm.get_json()["user"]["ai_daily_limit"] == 15

    # User A sees architect note immediately on /api/user/consultations
    switch_user(client_a, user_a)
    r_after = client_a.get(f"/api/user/consultations/{cs_id}")
    assert r_after.status_code == 200
    assert r_after.get_json()["consultation"]["architect_note"] == "დადასტურებულია არქიტექტორის მიერ"


def test_admin_project_metadata_and_knowledge_docs(app, client, make_user, login_as, tmp_path, monkeypatch):
    with app.app_context():
        admin_id = make_user(username="Admin2", email="admin2@example.com", is_admin=True)
        p = Project(area="300 მ²", main_image_url="")
        db.session.add(p)
        db.session.commit()
        pid = p.id

    login_as(client, admin_id)
    r_upd = client.put(
        f"/api/projects/{pid}",
        data={
            "area": "320 მ²",
            "title": "ვილა წყნეთში",
            "category": "residential",
            "location": "თბილისი, წყნეთი",
            "year": "2026",
            "display_order": "2",
            "description": "თანამედროვე კერძო სახლი",
        },
    )
    assert r_upd.status_code == 200
    proj = r_upd.get_json()["project"]
    assert proj["title"] == "ვილა წყნეთში"
    assert proj["category"] == "residential"
    assert proj["location"] == "თბილისი, წყნეთი"
    assert proj["year"] == 2026
    assert proj["display_order"] == 2

    # Knowledge doc upload, toggle, and delete
    import app as app_pkg

    monkeypatch.setattr(app_pkg, "get_knowledge_storage_dir", lambda: str(tmp_path))
    r_doc = client.post(
        "/api/admin/knowledge-docs",
        data={
            "code": "41",
            "title": "დადგენილება №41 ტესტი",
            "document": (io.BytesIO(b"Article 1 test content"), "decree_41.txt"),
        },
        content_type="multipart/form-data",
    )
    assert r_doc.status_code == 201
    doc_id = r_doc.get_json()["document"]["id"]

    r_tog = client.put(f"/api/admin/knowledge-docs/{doc_id}/toggle")
    assert r_tog.status_code == 200
    assert r_tog.get_json()["document"]["is_active"] is False

    r_del = client.delete(f"/api/admin/knowledge-docs/{doc_id}")
    assert r_del.status_code == 200
    with app.app_context():
        assert db.session.get(KnowledgeDocument, doc_id) is None

    # Contact inbox read/delete
    with app.app_context():
        sub = ContactSubmission(sender_email="lead@example.com", message="ტესტ მოთხოვნა")
        db.session.add(sub)
        db.session.commit()
        sub_id = sub.id
    r_c = client.get("/api/admin/contacts")
    assert r_c.status_code == 200
    assert r_c.get_json()["unread_count"] == 1
    assert client.put(f"/api/admin/contacts/{sub_id}/read", json={"is_read": True}).status_code == 200
    assert client.delete(f"/api/admin/contacts/{sub_id}").status_code == 200
