# ===== ARCHUB - მონაცემთა ბაზის მოდელები =====
# ეს ფაილი შეიცავს ყველა მონაცემთა ბაზის მოდელს
# მოდელები: User, Project, Photo, CarouselImage, ContactSubmission,
#           ConsultationSession, ConsultationMessage, GeneratedProject, KnowledgeDocument,
#           AiAgentConfig, ArchitectChatSession

from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
import hashlib
from datetime import datetime, timedelta
from typing import TYPE_CHECKING
from app.extensions import db
import secrets

# ===== მრავალ-მრავალ კავშირის ცხრილი =====
# მომხმარებლებისა და მოწონებული პროექტების კავშირი
project_likes = db.Table('project_likes',
    db.Column('user_id', db.Integer, db.ForeignKey('user.id'), primary_key=True),
    db.Column('project_id', db.Integer, db.ForeignKey('project.id'), primary_key=True)
)


# ===== მომხმარებლის მოდელი =====
class User(UserMixin, db.Model):
    """მომხმარებლის მოდელი - შეიცავს მომხმარებლის ძირითად ინფორმაციას"""
    id = db.Column(db.Integer, primary_key=True)  # უნიკალური ID
    username = db.Column(db.String(150), unique=True, nullable=False)  # მომხმარებლის სახელი
    email = db.Column(db.String(150), unique=True, nullable=False)  # ელ-ფოსტა
    password_hash = db.Column(db.String(256), nullable=False)  # დაშიფრული პაროლი
    is_admin = db.Column(db.Boolean, default=False)  # ადმინისტრატორის სტატუსი

    # მომხმარებლის პირადი ინფორმაცია
    first_name = db.Column(db.String(100), nullable=True)  # სახელი
    last_name = db.Column(db.String(100), nullable=True)  # გვარი
    phone = db.Column(db.String(50), nullable=True)  # ტელეფონის ნომერი
    created_at = db.Column(db.DateTime, nullable=True, default=datetime.utcnow)
    admin_note = db.Column(db.Text, nullable=True, default='')
    ai_daily_limit = db.Column(db.Integer, nullable=True)
    ai_generations_used = db.Column(db.Integer, nullable=False, default=0)

    # პაროლის აღდგენის ველები
    reset_token = db.Column(db.String(100), nullable=True)
    reset_token_expiry = db.Column(db.DateTime, nullable=True)
    __table_args__ = (
        db.Index('ux_user_reset_token', 'reset_token', unique=True),
        db.Index('ux_user_email_lower', db.func.lower(email), unique=True),
    )

    # კავშირი მოწონებულ პროექტებთან (მრავალ-მრავალ კავშირი)
    liked_projects = db.relationship('Project', secondary=project_likes, lazy='dynamic',
                                     backref=db.backref('liked_by_users', lazy='dynamic'))

    # კავშირი AI კონსულტაციებსა და დაგენერირებულ პროექტებთან
    consultations = db.relationship(
        'ConsultationSession',
        backref='user',
        lazy=True,
        cascade='all, delete-orphan',
        order_by='ConsultationSession.updated_at.desc()',
    )
    generated_projects = db.relationship(
        'GeneratedProject',
        backref='user',
        lazy=True,
        cascade='all, delete-orphan',
        order_by='GeneratedProject.created_at.desc()',
    )
    architect_sessions = db.relationship(
        'ArchitectChatSession',
        backref='user',
        lazy=True,
        cascade='all, delete-orphan',
        order_by='ArchitectChatSession.updated_at.desc()',
    )

    if TYPE_CHECKING:
        def __init__(
            self,
            username: str,
            email: str,
            password_hash: str = '',
            is_admin: bool = False,
            first_name: str | None = None,
            last_name: str | None = None,
            phone: str | None = None,
            admin_note: str | None = '',
            ai_daily_limit: int | None = None,
        ) -> None: ...

    def set_password(self, password):
        """პაროლის დაშიფვრა და შენახვა"""
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        """პაროლის შემოწმება"""
        return check_password_hash(self.password_hash, password)

    @classmethod
    def reset_token_digest(cls, token):
        """Return the stable digest stored in the database for a raw token."""
        if not isinstance(token, str):
            return None
        return hashlib.sha256(token.encode('utf-8')).hexdigest()

    def generate_reset_token(self):
        """პაროლის აღდგენის ტოკენის გენერირება (მოქმედებს 1 საათი)"""
        raw_token = secrets.token_urlsafe(32)
        self.reset_token = self.reset_token_digest(raw_token)
        self.reset_token_expiry = datetime.utcnow() + timedelta(hours=1)
        return raw_token

    def verify_reset_token(self, token):
        """ტოკენის შემოწმება"""
        token_digest = self.reset_token_digest(token)
        if not self.reset_token or not token_digest:
            return False
        if not secrets.compare_digest(self.reset_token, token_digest):
            return False
        if self.reset_token_expiry is None or datetime.utcnow() > self.reset_token_expiry:
            return False
        return True

    def clear_reset_token(self):
        """ტოკენის წაშლა გამოყენების შემდეგ"""
        self.reset_token = None
        self.reset_token_expiry = None

    def display_name(self):
        full = ' '.join(part for part in (self.first_name, self.last_name) if part and part.strip()).strip()
        return full or self.username or self.email

    def __repr__(self):
        return f'<User {self.username}>'


# ===== პროექტის მოდელი =====
class Project(db.Model):
    """პროექტის მოდელი - შეიცავს არქიტექტურული პროექტის ინფორმაციას"""
    id = db.Column(db.Integer, primary_key=True)  # უნიკალური ID
    area = db.Column(db.String(100), nullable=False)  # პროექტის ფართობი
    main_image_url = db.Column(db.String(200), nullable=True, default='')  # მთავარი სურათის URL
    title = db.Column(db.String(200), nullable=True, default='')
    category = db.Column(db.String(50), nullable=True, default='other')
    location = db.Column(db.String(150), nullable=True, default='')
    year = db.Column(db.Integer, nullable=True)
    description = db.Column(db.Text, nullable=True, default='')
    display_order = db.Column(db.Integer, nullable=True, default=0)

    # კავშირი Photo მოდელთან (ერთ-მრავალ კავშირი)
    photos = db.relationship('Photo', backref='project', lazy=True, cascade='all, delete-orphan')

    if TYPE_CHECKING:
        def __init__(
            self,
            area: str,
            main_image_url: str = '',
            title: str = '',
            category: str = 'other',
            location: str = '',
            year: int | None = None,
            description: str = '',
            display_order: int = 0,
        ) -> None: ...

    def __repr__(self):
        return f'<Project {self.id}: {self.title or self.area}>'


# ===== ფოტოს მოდელი =====
class Photo(db.Model):
    """ფოტოს მოდელი - შეიცავს პროექტის ფოტოების ინფორმაციას"""
    id = db.Column(db.Integer, primary_key=True)  # უნიკალური ID
    url = db.Column(db.String(200), nullable=False)  # ფოტოს URL
    project_id = db.Column(db.Integer, db.ForeignKey('project.id'), nullable=False)  # პროექტის ID
    order = db.Column(db.Integer, default=0)  # ფოტოს რიგითობა პროექტში

    if TYPE_CHECKING:
        def __init__(
            self,
            url: str,
            project_id: int | None = None,
            order: int = 0,
        ) -> None: ...

    def __repr__(self):
        return f'<Photo {self.id}: {self.url}>'


# ===== კარუსელის ფოტოს მოდელი =====
class CarouselImage(db.Model):
    """კარუსელის ფოტოს მოდელი - შეიცავს მთავარი გვერდის კარუსელის ფოტოების ინფორმაციას"""
    id = db.Column(db.Integer, primary_key=True)  # უნიკალური ID
    url = db.Column(db.String(200), nullable=False)  # ფოტოს URL
    order = db.Column(db.Integer, default=0)  # ფოტოს რიგითობა კარუსელში
    is_active = db.Column(db.Boolean, default=True)  # არის თუ არა ფოტო აქტიური
    created_at = db.Column(db.DateTime, default=datetime.utcnow)  # შექმნის თარიღი

    if TYPE_CHECKING:
        def __init__(
            self,
            url: str,
            order: int = 0,
            is_active: bool = True,
        ) -> None: ...

    def __repr__(self):
        return f'<CarouselImage {self.id}: {self.url}>'


# ===== კონტაქტის ფორმის მოდელი =====
class ContactSubmission(db.Model):
    """კონტაქტის ფორმის მოდელი - შეიცავს შემოსულ შეტყობინებებს"""
    id = db.Column(db.Integer, primary_key=True)
    sender_email = db.Column(db.String(150), nullable=False)
    message = db.Column(db.Text, nullable=False)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)
    is_read = db.Column(db.Boolean, default=False)

    if TYPE_CHECKING:
        def __init__(
            self,
            sender_email: str,
            message: str,
            is_read: bool = False,
        ) -> None: ...

    def __repr__(self):
        return f'<ContactSubmission {self.id} from {self.sender_email}>'


# ===== AI კონსულტაციის სესიის მოდელი =====
class ConsultationSession(db.Model):
    """მომხმარებლის AI სამართლებრივი/ნორმატიული კონსულტაციის სესია"""
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    title = db.Column(db.String(220), nullable=False, default='ახალი კონსულტაცია')
    topics_json = db.Column(db.Text, nullable=False, default='[]')
    status = db.Column(db.String(40), nullable=False, default='active')
    architect_note = db.Column(db.Text, nullable=True, default='')
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    messages = db.relationship(
        'ConsultationMessage',
        backref='session',
        lazy=True,
        cascade='all, delete-orphan',
        order_by='ConsultationMessage.id.asc()',
    )

    def __repr__(self):
        return f'<ConsultationSession {self.id} user={self.user_id}>'


# ===== AI კონსულტაციის შეტყობინების მოდელი =====
class ConsultationMessage(db.Model):
    """AI კონსულტაციის თითოეული შეტყობინება და მითითებული მუხლები"""
    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey('consultation_session.id', ondelete='CASCADE'), nullable=False, index=True)
    role = db.Column(db.String(20), nullable=False)  # 'user' | 'assistant'
    content = db.Column(db.Text, nullable=False)
    citations_json = db.Column(db.Text, nullable=False, default='[]')
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    def __repr__(self):
        return f'<ConsultationMessage {self.id} session={self.session_id} role={self.role}>'


# ===== AI დაგენერირებული სახლის კონცეფციის მოდელი =====
class GeneratedProject(db.Model):
    """მომხმარებლისთვის AI-ით დაგენერირებული სახლის 2 რენდერი და სართულის გეგმები"""
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    title = db.Column(db.String(220), nullable=False, default='სახლის კონცეფცია')
    brief_json = db.Column(db.Text, nullable=False, default='{}')
    render_1_url = db.Column(db.String(300), nullable=True, default='')
    render_2_url = db.Column(db.String(300), nullable=True, default='')
    floorplans_json = db.Column(db.Text, nullable=False, default='[]')
    ai_summary = db.Column(db.Text, nullable=True, default='')
    status = db.Column(db.String(40), nullable=False, default='draft')  # draft | quote_requested | in_review | completed
    architect_note = db.Column(db.Text, nullable=True, default='')
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    def __repr__(self):
        return f'<GeneratedProject {self.id} user={self.user_id}>'


# ===== AI ნორმატიული ცოდნის ბაზის დოკუმენტი =====
class KnowledgeDocument(db.Model):
    """ადმინის მიერ ატვირთული სამართლებრივი დადგენილება AI RAG ბაზისთვის"""
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(60), nullable=False, index=True)  # '41' | '732' | '14-39' | '261' | 'code' | 'other'
    title = db.Column(db.String(250), nullable=False)
    filename = db.Column(db.String(250), nullable=False)
    stored_path = db.Column(db.String(350), nullable=False)
    file_size = db.Column(db.Integer, nullable=False, default=0)
    chunks_count = db.Column(db.Integer, nullable=False, default=0)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    uploaded_by = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='SET NULL'), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    def __repr__(self):
        return f'<KnowledgeDocument {self.id} [{self.code}] {self.title}>'


# ===== AI აგენტების კონფიგურაცია (ადმინ პანელიდან მართვადი) =====
class AiAgentConfig(db.Model):
    """ადმინის მიერ მართული AI აგენტის პრომპტი, Gemini მოდელი და პარამეტრები"""
    id = db.Column(db.Integer, primary_key=True)
    slug = db.Column(db.String(60), unique=True, nullable=False, index=True)  # e.g. 'architect'
    is_enabled = db.Column(db.Boolean, nullable=False, default=True)
    display_name = db.Column(db.String(120), nullable=False, default='AI არქიტექტორი')
    welcome_message = db.Column(db.Text, nullable=False, default='')
    system_prompt = db.Column(db.Text, nullable=False, default='')
    render_style_prompt = db.Column(db.Text, nullable=False, default='')
    chat_model = db.Column(db.String(120), nullable=False, default='gemini-3.5-flash-lite')
    image_model = db.Column(db.String(120), nullable=False, default='gemini-3.1-flash-lite-image')
    temperature = db.Column(db.Float, nullable=False, default=0.5)
    max_output_tokens = db.Column(db.Integer, nullable=False, default=2048)
    image_aspect_ratio = db.Column(db.String(20), nullable=False, default='16:9')
    image_size = db.Column(db.String(20), nullable=False, default='1K')
    daily_limit = db.Column(db.Integer, nullable=False, default=1)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    updated_by = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='SET NULL'), nullable=True)

    def __repr__(self):
        return f'<AiAgentConfig {self.slug} chat={self.chat_model} img={self.image_model}>'


# ===== AI არქიტექტორის დიალოგის სესია =====
class ArchitectChatSession(db.Model):
    """მომხმარებლისა და AI არქიტექტორის ეტაპობრივი გამოკითხვის სესია"""
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    title = db.Column(db.String(220), nullable=False, default='ახალი სახლის პროექტი')
    status = db.Column(db.String(40), nullable=False, default='interviewing')  # interviewing | ready | generated
    brief_json = db.Column(db.Text, nullable=False, default='{}')
    messages_json = db.Column(db.Text, nullable=False, default='[]')
    progress_pct = db.Column(db.Integer, nullable=False, default=0)
    last_interaction_id = db.Column(db.String(200), nullable=True, default='')
    generated_project_id = db.Column(
        db.Integer,
        db.ForeignKey('generated_project.id', ondelete='SET NULL'),
        nullable=True,
        index=True,
    )
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    generated_project = db.relationship('GeneratedProject', foreign_keys=[generated_project_id], lazy=True)

    def __repr__(self):
        return f'<ArchitectChatSession {self.id} user={self.user_id} status={self.status}>'
