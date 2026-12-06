import base64
from io import BytesIO
import json
from pathlib import Path
from types import SimpleNamespace

from PIL import Image

from app import app as flask_app
from app.extensions import db
from app.models import User
import app.ai_architect as ai_architect_mod


def _make_sample_jpeg_bytes(color=(180, 110, 75), size=(160, 90)):
    buf = BytesIO()
    img = Image.new('RGB', size, color=color)
    img.save(buf, format='JPEG', quality=85)
    return buf.getvalue()


def test_public_config_hides_prompts_and_guests_cannot_access_sessions(client):
    res = client.get('/api/ai/architect/config')
    assert res.status_code == 200
    data = res.get_json()
    assert data['success'] is True
    cfg = data['config']
    assert cfg['is_enabled'] is True
    assert 'system_prompt' not in cfg
    assert 'render_style_prompt' not in cfg
    assert 'api_key_status' not in cfg

    # Guests are blocked from all chat/session endpoints
    assert client.get('/api/ai/architect/sessions').status_code == 401
    assert client.post('/api/ai/architect/sessions').status_code == 401
    assert client.post('/api/ai/architect/sessions/1/message', json={'message': 'hi'}).status_code == 401
    assert client.post('/api/ai/architect/sessions/1/generate').status_code == 401


def test_admin_config_crud_and_authorization(client, make_user, login_as):
    regular_id = make_user(username='Client One', email='client1@example.com', is_admin=False)
    admin_id = make_user(username='Admin One', email='admin1@example.com', is_admin=True)

    login_as(client, regular_id)
    assert client.get('/api/admin/ai/architect/config').status_code == 403
    assert client.put('/api/admin/ai/architect/config', json={'chat_model': 'gemini-4-carbon'}).status_code == 403

    login_as(client, admin_id)
    get_res = client.get('/api/admin/ai/architect/config')
    assert get_res.status_code == 200
    payload = get_res.get_json()
    assert payload['success'] is True
    assert payload['config']['chat_model'] == 'gemini-3.5-flash-lite'
    assert payload['config']['image_model'] == 'gemini-3.1-flash-lite-image'
    assert len(payload['config']['chat_models']) >= 4
    assert len(payload['config']['image_models']) >= 3

    put_res = client.put('/api/admin/ai/architect/config', json={
        'is_enabled': True,
        'display_name': 'AI არქიტექტორი PRO',
        'welcome_message': 'გამარჯობა, {name}! დავიწყოთ სახლის პროექტი.',
        'system_prompt': 'შენ ხარ Archub-ის არქიტექტორი. იკითხე ნაკვეთზე და სართულებზე.',
        'render_style_prompt': 'Minimalist Tbilisi concrete and oak villa, golden hour.',
        'chat_model': 'gemini-4-neon',
        'image_model': 'gemini-nano-banana-2.1',
        'temperature': 0.35,
        'max_output_tokens': 3072,
        'image_aspect_ratio': '4:3',
        'image_size': '2K',
        'daily_limit': 3,
    })
    assert put_res.status_code == 200
    updated = put_res.get_json()['config']
    assert updated['chat_model'] == 'gemini-4-neon'
    assert updated['image_model'] == 'gemini-nano-banana-2.1'
    assert updated['temperature'] == 0.35
    assert updated['image_aspect_ratio'] == '4:3'
    assert updated['image_size'] == '2K'
    assert updated['daily_limit'] == 3

    # Invalid temperature rejected cleanly
    bad_res = client.put('/api/admin/ai/architect/config', json={'temperature': 5.0})
    assert bad_res.status_code == 400


def test_full_interview_and_concept_generation_persists_renders_and_floorplans(
    client, make_user, login_as, monkeypatch
):
    regular_id = make_user(
        username='Giorgi Beridze',
        email='giorgi@example.com',
        is_admin=False,
    )
    reg_user = db.session.get(User, regular_id)
    reg_user.first_name = 'გიორგი'
    reg_user.last_name = 'ბერიძე'
    db.session.commit()
    admin_id = make_user(username='Studio Admin', email='studio@example.com', is_admin=True)

    # Default allowance is strictly 1 free variant per client
    login_as(client, admin_id)
    assert client.get('/api/admin/ai/architect/config').get_json()['config']['daily_limit'] == 1

    # Fake Gemini Interactions API client (no real network calls)
    render_1_b64 = base64.b64encode(_make_sample_jpeg_bytes((200, 120, 80))).decode('ascii')
    render_2_b64 = base64.b64encode(_make_sample_jpeg_bytes((70, 130, 175))).decode('ascii')
    image_calls = []

    class FakeInteractions:
        def create(self, **kwargs):
            resp_fmt = kwargs.get('response_format') or {}
            if resp_fmt.get('type') == 'image':
                image_calls.append(kwargs)
                if len(image_calls) == 1:
                    return SimpleNamespace(
                        id='int_img_1',
                        output_image=SimpleNamespace(data=render_1_b64, mime_type='image/jpeg'),
                    )
                return SimpleNamespace(
                    id='int_img_2',
                    output_image=SimpleNamespace(data=render_2_b64, mime_type='image/jpeg'),
                )

            schema_props = (resp_fmt.get('schema') or {}).get('properties') or {}
            if 'floorplans' in schema_props:
                concept_json = {
                    'title_ka': 'თანამედროვე 2-სართულიანი სახლი მცხეთაში',
                    'summary_ka': 'მინიმალისტური 2-სართულიანი სახლი პანორამული ვიტრაჟებით და ბაღის ტერასით.',
                    'massing_en': 'L-shaped 2-story contemporary concrete and timber villa with flat roof.',
                    'render_1_prompt_en': 'Front 3/4 view of a 2-story contemporary concrete and timber house in Mtskheta.',
                    'render_2_prompt_en': 'Rear garden and terrace 3/4 view of the same 2-story house.',
                    'floorplans': [
                        {
                            'floor': 1,
                            'title': 'პირველი სართული',
                            'overall_width_m': 12.5,
                            'overall_depth_m': 9.6,
                            'total_area_sqm': 120,
                            'rooms': [
                                {'name': 'მისაღები და სასადილო', 'area_sqm': 42, 'zone': 'living', 'x': 0, 'y': 0, 'w': 60, 'h': 60},
                                {'name': 'სამზარეულო', 'area_sqm': 18, 'zone': 'kitchen', 'x': 60, 'y': 0, 'w': 40, 'h': 60},
                                {'name': 'ჰოლი და კიბე', 'area_sqm': 16, 'zone': 'hall', 'x': 0, 'y': 60, 'w': 40, 'h': 40},
                                {'name': 'სველი წერტილი', 'area_sqm': 8, 'zone': 'bath', 'x': 40, 'y': 60, 'w': 20, 'h': 40},
                                {'name': 'ტერასა', 'area_sqm': 24, 'zone': 'terrace', 'x': 60, 'y': 60, 'w': 40, 'h': 40},
                            ],
                        },
                        {
                            'floor': 2,
                            'title': 'მეორე სართული',
                            'overall_width_m': 12.5,
                            'overall_depth_m': 9.6,
                            'total_area_sqm': 98,
                            # Intentionally overlapping coords to exercise BSP auto-tiling sanitizer!
                            'rooms': [
                                {'name': 'მთავარი საძინებელი', 'area_sqm': 26, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 90, 'h': 90},
                                {'name': 'საძინებელი 2', 'area_sqm': 18, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 90, 'h': 90},
                                {'name': 'საძინებელი 3', 'area_sqm': 16, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 90, 'h': 90},
                                {'name': 'სააბაზანო', 'area_sqm': 10, 'zone': 'bath', 'x': 0, 'y': 0, 'w': 90, 'h': 90},
                            ],
                        },
                    ],
                }
                return SimpleNamespace(id='int_spec', output_text=json.dumps(concept_json, ensure_ascii=False))

            interview_json = {
                'reply_ka': 'შესანიშნავია! მცხეთის 600 მ² სწორ ნაკვეთზე 2-სართულიანი თანამედროვე სახლი კარგად მოთავსდება. შეგიძლიათ დააჭიროთ გენერაციას.',
                'project_title_ka': '2-სართულიანი სახლი მცხეთაში',
                'brief': {
                    'ლოკაცია': 'მცხეთა',
                    'რეგულაცია': '№261 დადგენილება',
                    'ნაკვეთის ფართობი': '600 მ²',
                    'ნაკვეთის ზომები': '20x30მ',
                    'საზღვრები (გზა/მეზობელი)': '20მ წინ ქუჩა, 3 მხარეს მეზობელი',
                    'ქანობი და დონეთა სხვაობა': 'სწორი',
                    'შენობის ფუნქცია': 'ინდივიდუალური საცხოვრებელი სახლი',
                    'ოთახები': '3 საძინებელი, მისაღები, სამზარეულო',
                    'საერთო ფართობი': '210 მ²',
                    'სართულიანობა და სარდაფი': '2 სართული, სარდაფით',
                    'სახურავი': 'ბრტყელი',
                    'სტილი': 'თანამედროვე მინიმალიზმი',
                    'აუზი': 'ღია აუზი ეზოში',
                    'ავტოფარეხი': 'დახურული ავტოფარეხი',
                },
                'missing_topics': [],
                'progress_pct': 95,
                'ready_to_generate': True,
                'quick_replies': ['დავაგენერიროთ ახლავე', 'დავამატოთ აუზი'],
            }
            return SimpleNamespace(id='int_turn_1', output_text=json.dumps(interview_json, ensure_ascii=False))

    monkeypatch.setattr(ai_architect_mod, 'get_genai_client', lambda: SimpleNamespace(interactions=FakeInteractions()))

    login_as(client, regular_id)

    # 1. Start session -> personalized Georgian greeting with first_name!
    s_res = client.post('/api/ai/architect/sessions')
    assert s_res.status_code == 201
    session_data = s_res.get_json()['session']
    session_id = session_data['id']
    assert 'გიორგი' in session_data['messages'][0]['content']

    # 2. Send client brief message
    m_res = client.post(
        f'/api/ai/architect/sessions/{session_id}/message',
        json={'message': 'მაქვს 600 მ² სწორი მიწა მცხეთაში, მინდა 2-სართულიანი თანამედროვე სახლი 3 საძინებლით.'},
    )
    assert m_res.status_code == 200
    m_sess = m_res.get_json()['session']
    assert m_sess['ready_to_generate'] is True
    assert m_sess['progress_pct'] >= 90
    assert m_sess['brief']['ლოკაცია'] == 'მცხეთა'

    # 3. Generate 2 renders + 2 schematic floorplans
    g_res = client.post(f'/api/ai/architect/sessions/{session_id}/generate')
    assert g_res.status_code == 201
    g_payload = g_res.get_json()
    project = g_payload['project']
    assert project['render_1_url'].startswith('static/uploads/generated/')
    assert project['render_2_url'].startswith('static/uploads/generated/')
    assert len(project['floorplans']) == 2
    assert project['floorplans'][0]['overall_width_m'] == 12.5
    assert project['floorplans'][0]['overall_depth_m'] == 9.6
    # Verify overlapping Floor 2 rooms were auto-tiled cleanly without overlaps!
    assert ai_architect_mod._geometry_is_clean(project['floorplans'][1]['rooms']) is True
    # Verify Render #1 & #2 both received the deterministic plan-to-render coherence lock,
    # and Render #2 received Render #1 as multimodal image reference!
    assert len(image_calls) == 2
    assert 'STRICT PLAN-TO-RENDER COHERENCE CONTRACT' in image_calls[0]['input']
    assert isinstance(image_calls[1]['input'], list)
    assert any(part.get('type') == 'image' for part in image_calls[1]['input'])
    assert any('STRICT PLAN-TO-RENDER COHERENCE CONTRACT' in str(part.get('text', '')) for part in image_calls[1]['input'])

    # Verify both renders are real Pillow-readable JPEGs on disk
    upload_root = Path(flask_app.config['UPLOAD_FOLDER'])
    r1_file = upload_root / 'generated' / Path(project['render_1_url']).name
    r2_file = upload_root / 'generated' / Path(project['render_2_url']).name
    assert r1_file.is_file()
    assert r2_file.is_file()
    with Image.open(r1_file) as im1:
        assert im1.format == 'JPEG'
    with Image.open(r2_file) as im2:
        assert im2.format == 'JPEG'

    # 4. Persisted in user's personal cabinet (/api/user/generated-projects)
    my_res = client.get('/api/user/generated-projects')
    assert my_res.status_code == 200
    my_items = my_res.get_json()['projects']
    assert len(my_items) == 1
    assert my_items[0]['id'] == project['id']

    # 5. Free 1-variant limit blocks second generation with 402 + upgrade_required
    s2 = client.post('/api/ai/architect/sessions').get_json()['session']
    client.post(f"/api/ai/architect/sessions/{s2['id']}/message", json={'message': 'მეორე სახლი'})
    quota_res = client.post(f"/api/ai/architect/sessions/{s2['id']}/generate")
    assert quota_res.status_code == 402
    assert quota_res.get_json()['upgrade_required'] is True

    # Client can submit a paid-variant upgrade request into Admin Inbox
    upg_res = client.post('/api/ai/architect/request-upgrade', json={'note': 'მინდა მე-2 ვარიანტი'})
    assert upg_res.status_code == 201

    # 6. Visible in Admin CRM dossier (/api/admin/user/<id>/workspace)
    login_as(client, admin_id)
    crm_res = client.get(f'/api/admin/user/{regular_id}/workspace')
    assert crm_res.status_code == 200
    crm_data = crm_res.get_json()
    assert len(crm_data['generated_projects']) == 1
    assert crm_data['user']['ai_generations_used'] == 1

    # 7. Deleting the generated project cleans up render files on disk,
    #    AND does NOT reset the 1-free-variant allowance (anti-abuse check!)
    login_as(client, regular_id)
    del_res = client.delete(f"/api/user/generated-projects/{project['id']}")
    assert del_res.status_code == 200
    assert not r1_file.exists()
    assert not r2_file.exists()
    still_blocked = client.post(f"/api/ai/architect/sessions/{s2['id']}/generate")
    assert still_blocked.status_code == 402

    # 8. Admin raising user limit to 2 in CRM unlocks a paid 2nd variant cleanly
    login_as(client, admin_id)
    bump_res = client.put(f'/api/admin/user/{regular_id}/crm', json={'ai_daily_limit': 2})
    assert bump_res.status_code == 200
    login_as(client, regular_id)
    s2_check = client.get(f"/api/ai/architect/sessions/{s2['id']}").get_json()
    assert s2_check['quota']['remaining'] == 1
    assert s2_check['quota']['upgrade_required'] is False


def test_admin_test_connection_reports_missing_key_cleanly(client, make_user, login_as, monkeypatch):
    admin_id = make_user(username='Key Admin', email='keyadmin@example.com', is_admin=True)
    login_as(client, admin_id)
    monkeypatch.delenv('GEMINI_API_KEY', raising=False)
    monkeypatch.delenv('GOOGLE_API_KEY', raising=False)

    res = client.post('/api/admin/ai/architect/test')
    assert res.status_code == 503
    assert 'GEMINI_API_KEY' in res.get_json()['error']


def test_default_prompt_covers_regulation_slope_styles_pool_garage_and_basement_sort():
    prompt = ai_architect_mod.DEFAULT_SYSTEM_PROMPT
    assert '14-39' in prompt
    assert '261' in prompt
    assert 'ქანობი' in prompt
    assert 'სარდაფ' in prompt
    assert 'აუზი' in prompt
    assert 'ავტოფარეხი' in prompt
    assert 'რამეს ხომ არ დაამატებდით' in prompt

    # Basement (-1) should sort cleanly before Floor 1 and Floor 2
    plans = ai_architect_mod.sanitize_floorplans([
        {'floor': 2, 'overall_width_m': 11, 'overall_depth_m': 9, 'total_area_sqm': 95, 'rooms': []},
        {'floor': -1, 'overall_width_m': 11, 'overall_depth_m': 9, 'total_area_sqm': 76, 'rooms': []},
        {'floor': 1, 'overall_width_m': 11, 'overall_depth_m': 9, 'total_area_sqm': 105, 'rooms': []},
    ], {})
    assert [p['floor'] for p in plans] == [-1, 1, 2]
    assert plans[0]['title'] == 'სარდაფის სართული'
    assert all(ai_architect_mod._geometry_is_clean(p['rooms']) for p in plans)
