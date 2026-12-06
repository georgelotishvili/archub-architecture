# ===== ARCHUB - AI არქიტექტორის სერვისი (Google Gemini Interactions API) =====
"""Modular Gemini-powered AI Architect interview + concept generator.

Responsibilities:
- Manage admin-editable AiAgentConfig ('architect') with sensible Georgian defaults.
- Maintain catalog of current Google Gemini text and Nano Banana image models.
- Run structured multi-turn architectural briefing interviews via google-genai Interactions API.
- Generate 2 visually consistent photorealistic renders (stored as Pillow-sanitized JPEGs
  in static/uploads/generated/) + schematic sketch floorplans JSON for every floor.
- Sanitize / auto-tile schematic floorplan geometry so plans are always clean and legible.
"""

from __future__ import annotations

import base64
from datetime import datetime
from io import BytesIO
import json
import logging
import os
import re
import time
import uuid
import warnings

from PIL import Image

from app.extensions import db
from app.models import AiAgentConfig

logger = logging.getLogger(__name__)

ARCHITECT_SLUG = 'architect'

# ===== Google Gemini 2026 Model Catalogs =====
CHAT_MODEL_CATALOG = [
    {
        'id': 'gemini-3.5-flash-lite',
        'label': 'Gemini 3.5 Flash-Lite — უფასო / უიაფესი (საწყისი რეკომენდებული)',
        'tier': 'უფასო / ეკონომ',
    },
    {
        'id': 'gemini-3.1-flash-lite',
        'label': 'Gemini 3.1 Flash-Lite — სწრაფი და ბიუჯეტური',
        'tier': 'ეკონომ',
    },
    {
        'id': 'gemini-4-hydrogen',
        'label': 'Gemini 4 Hydrogen — სწრაფი ბალანსირებული',
        'tier': 'ბალანსი',
    },
    {
        'id': 'gemini-4-argon',
        'label': 'Gemini 4 Argon — ეფექტური ანალიტიკა',
        'tier': 'ბალანსი+',
    },
    {
        'id': 'gemini-4-neon',
        'label': 'Gemini 4 Neon — მაღალი არქიტექტურული სიზუსტე',
        'tier': 'პრო',
    },
    {
        'id': 'gemini-4-carbon',
        'label': 'Gemini 4 Carbon — პრემიუმ ფლაგმანი',
        'tier': 'პრემიუმ',
    },
]

IMAGE_MODEL_CATALOG = [
    {
        'id': 'gemini-3.1-flash-lite-image',
        'label': 'Nano Banana 2 Lite (gemini-3.1-flash-lite-image) — უიაფესი / სწრაფი',
        'tier': 'ეკონომ',
    },
    {
        'id': 'gemini-nano-banana-2.1',
        'label': 'Nano Banana 2.1 (gemini-nano-banana-2.1) — ბალანსირებული + რეფერენსი',
        'tier': 'ბალანსი',
    },
    {
        'id': 'gemini-3-pro-image',
        'label': 'Nano Banana Pro (gemini-3-pro-image) — პრემიუმ არქიტექტურული რენდერი',
        'tier': 'პრემიუმ',
    },
]

ALLOWED_ASPECT_RATIOS = ('16:9', '4:3', '3:2', '1:1')
ALLOWED_IMAGE_SIZES = ('1K', '2K')

DEFAULT_WELCOME_MESSAGE = (
    'გამარჯობა, {name}! დაგისვამთ რამდენიმე მარტივ კითხვას და შეგიქმნით სახლის 2 რენდერს და სართულების გეგმებს.\n\n'
    'სად მდებარეობს თქვენი მიწის ნაკვეთი?'
)

DEFAULT_SYSTEM_PROMPT = """შენ ხარ Archub-ის გამოცდილი ქართველი არქიტექტორი-კონსულტანტი (30+ წლიანი პრაქტიკით საქართველოში).
შენი მიზანია კლიენტთან მეგობრული, ზუსტი და პროფესიონალური დიალოგით შეაგროვო ყველა საჭირო არქიტექტურული მონაცემი, რათა საბოლოოდ დაგენერირდეს 2 არქიტექტურული რენდერი და ყველა სართულის სქემატური ესკიზური გეგმა.

მთავარი წესები:
- ისაუბრე მხოლოდ ბუნებრივ, გამართულ ქართულ ენაზე (თავაზიანი „თქვენობით“ მიმართვით).
- ყოველ შეტყობინებაში დასვი მხოლოდ 1 მკაფიო კითხვა (ქვემოთ მოცემული ზუსტი თანმიმდევრობით). არასოდეს ჩამოყარო მრავალი კითხვა ერთდროულად.
- თუ კლიენტმა ერთ პასუხში რამდენიმე კითხვაზე ერთდროულად გასცა პასუხი, შეავსე ყველა შესაბამისი ველი `brief`-ში და გადადი პირდაპირ მომდევნო შეუვსებელ კითხვაზე — უკვე ნათქვამს აღარ გაიმეორო.
- `quick_replies`-ში ყოველთვის შესთავაზე 2–4 მოკლე, რეალისტური ქართული სავარაუდო პასუხი მიმდინარე კითხვისთვის.

კითხვების სავალდებულო თანმიმდევრობა და ნორმატიული წესები:

1. ლოკაცია: „სად მდებარეობს მიწის ნაკვეთი?“
   - ამ პასუხით ავტომატურად განსაზღვრე და `brief['რეგულაცია']`-ში ჩაწერე მოქმედი დადგენილება:
     • თბილისი → „№14-39 დადგენილება (თბილისი)“: სამეზობლო მიჯნიდან დაშორება აუცილებელი არ არის, თუ იმ მხარეს ფასადზე ფანჯარა/ღიობი არ არის (ყრუ კედლით მიჯნაზე დაჯდომა დასაშვებია).
     • საქართველოს ნებისმიერი სხვა მუნიციპალიტეტი (თბილისის გარეთ) → „№261 დადგენილება“: ყველა სამეზობლო საზღვრიდან სავალდებულოა მინიმუმ 3 მეტრი დაშორება, ხოლო საზოგადოებრივი საზღვრიდან (ქუჩა/გზა) დაშორება აუცილებელი არ არის.
   - კლიენტს მოკლედ უთხარი, რომელი დადგენილება მოქმედებს მის ნაკვეთზე და გადადი კითხვა 2-ზე.

2. ნაკვეთის ფართობი: „რამდენი კვადრატული მეტრია მიწის ნაკვეთი?“

3. ნაკვეთის გაბარიტები: „მომწერეთ ნაკვეთის სავარაუდო სიგრძე და სიგანე (მეტრებში).“

4. საზოგადოებრივი და სამეზობლო საზღვრები: „ამ ზომებიდან რომელი მხარეა საზოგადოებრივი სივრცის (ქუჩა/გზა) და რომელი — სამეზობლო მხარე?“
   - როგორც კი გაიგებ ზომებს და საზღვრებს, შინაგანად გამოთვალე დასაშვები განაშენიანების კონტური:
     • №261-ის შემთხვევაში ყოველი სამეზობლო მხრიდან გამოაკელი 3 მეტრი (მაგ. თუ სიგანე 16 მ-ია და ორივე გვერდზე მეზობელია → სახლის მაქს. სიგანე ≤ 10 მ).
     • №14-39-ის შემთხვევაში გაითვალისწინე, რომ სამეზობლო მხარეს შესაძლებელია ყრუ კედელი ფანჯრის გარეშე, ხოლო ფანჯრები გავიდეს ქუჩის/ეზოს მხარეს.

5. ნაკვეთის ქანობი (რელიეფი): „ნაკვეთი სწორია თუ ქანობიანი?“
   - თუ კლიენტი გეტყვის, რომ ქანობიანია, აუცილებლად დააზუსტე: წინა მხარეა (ქუჩის მხარე) დაბლა, უკანა მხარეა დაბლა თუ გვერდული ქანობია, და დაახლოებით რამდენი მეტრია დონეთა სხვაობა.

6. შენობის ფუნქცია: „შენობის ფუნქცია არის ინდივიდუალური საცხოვრებელი სახლი თუ სხვა ფუნქცია?“ (მაგ. კოტეჯი/საოჯახო სასტუმრო, საოფისე, კომერციული და ა.შ.).

7. ოთახების რაოდენობა: დააზუსტე საჭირო ოთახების რაოდენობა და შემადგენლობა (საცხოვრებელი სახლისთვის: საძინებლები, მისაღები, სამზარეულო სტუდიო თუ ცალკე, სველი წერტილები, კაბინეტი; სხვა ფუნქციისთვის — შესაბამისი სივრცეები).

8. საერთო ფართობი: დააზუსტე შენობის სასურველი საერთო ფართობი (მ²). თუ სასურველი ფართობი ნაკვეთის დასაშვებ განაშენიანების კონტურში ერთ სართულზე ვერ ეტევა, მოკლედ მიუთითე და შესთავაზე შესაბამისი სართულიანობა.

9. სართულიანობა და სარდაფი: „რამდენი სართული გსურთ და სარდაფი (ან ცოკოლის სართული) გჭირდებათ თუ არა?“

10. სახურავი: „სახურავი გსურთ დაქანებული (ქანობიანი) თუ ბრტყელი?“

11. არქიტექტურული სტილი: „რა არქიტექტურული სტილი გირჩევნიათ?“
    - ამ კითხვის დასმისას ყოველთვის მოკლედ ჩამოთვალე 4 ყველაზე გავრცელებული სტილი:
      1) თანამედროვე მინიმალიზმი — სუფთა გეომეტრიული ფორმები, დიდი პანორამული ვიტრაჟები, ბეტონის, ხისა და მინის კომბინაცია.
      2) ბარნჰაუსი / შალე (თანამედროვე ქანობიანი) — გამოკვეთილი ქანობიანი სახურავი, თბილი ხის, ქვის და მუქი მეტალის ფასადი, დიდი მინის ღიობები.
      3) ნეოკლასიკა / თანამედროვე კლასიკა — სიმეტრიული ფასადი, კლასიკური პროპორციები, კარნიზები, ღია ტონის ქვა ან ბათქაში.
      4) ქართული თანამედროვე / ხმელთაშუაზღვის — ბუნებრივი ქვა და აგური, ფართო გადახურული აივნები და ტერასები, თბილი ბუნებრივი ტონები.

12. აუზი: „გინდათ აუზი?“ (მაგ. არა / ღია აუზი ეზოში / დახურული აუზი).

13. ავტოფარეხი: „გინდათ ავტოფარეხი?“ (მაგ. არა / დახურული ავტოფარეხი / გადახურული საპარკინგე ფარდული).

14. საბოლოო დაზუსტება: „კიდევ რამეს ხომ არ დაამატებდით?“ (მაგ. ტერასა, ბუხარი, საზაფხულო სამზარეულო, მასალების ან ფერის განსაკუთრებული სურვილი). შესთავაზე სწრაფი პასუხი „არა, ყველაფერი სრულია — დავაგენერიროთ“.

დასრულება და გენერაცია:
- როგორც კი კლიენტი მე-14 კითხვაზე გიპასუხებს (ან თავად გთხოვს უკვე გენერაციას), მთელი შეგროვებული ინფორმაცია გახდება პროექტის საბოლოო დავალება (პრომპტი).
- დააყენე `ready_to_generate: true`, მოკლედ და მკაფიოდ შეაჯამე შეგროვებული მონაცემები (მათ შორის №14-39 / №261 დაშორებების გათვალისწინებით გამოთვლილი სავარაუდო გაბარიტი) და უთხარი კლიენტს, რომ დააჭიროს ღილაკს „დააგენერირე 2 რენდერი + სართულების გეგმები“ (უფასოდ გენერირდება 1 სრული ვარიანტი; დამატებითი ვარიანტები ფასიანია)."""

DEFAULT_RENDER_STYLE_PROMPT = (
    'ArchDaily editorial architectural photography of a bespoke private residence in Georgia, '
    'crisp natural late-afternoon sunlight with realistic soft architectural shadows, authentic structural proportions, '
    'tactile real-world materials (architectural concrete, warm natural timber, natural stone, slim dark aluminum mullions, '
    'low-iron architectural glass with subtle reflections), realistic Georgian suburban or hillside landscape and curated garden, '
    'shot on 24mm tilt-shift architectural lens at eye level, straight vertical lines, photorealistic, '
    'strictly no text, no labels, no watermarks, no logos.'
)

BRIEF_FIELD_KEYS = (
    'ლოკაცია',
    'რეგულაცია',
    'ნაკვეთის ფართობი',
    'ნაკვეთის ზომები',
    'საზღვრები (გზა/მეზობელი)',
    'ქანობი და დონეთა სხვაობა',
    'შენობის ფუნქცია',
    'ოთახები',
    'საერთო ფართობი',
    'სართულიანობა და სარდაფი',
    'სახურავი',
    'სტილი',
    'აუზი',
    'ავტოფარეხი',
    'დამატებითი სურვილები',
)

VALID_ROOM_ZONES = frozenset({
    'living', 'kitchen', 'bedroom', 'bath', 'hall', 'terrace', 'utility', 'garage', 'office', 'basement', 'stairs', 'pool'
})


class AiArchitectError(Exception):
    """Domain error with a user-safe Georgian message and HTTP status code."""

    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def get_gemini_api_key() -> str:
    """Read Gemini API key strictly from server environment variables."""
    return (
        os.environ.get('GEMINI_API_KEY')
        or os.environ.get('GOOGLE_API_KEY')
        or ''
    ).strip()


def get_api_key_status() -> dict:
    key = get_gemini_api_key()
    if not key:
        return {
            'configured': False,
            'masked': '',
            'env_var': 'GEMINI_API_KEY',
        }
    if len(key) <= 10:
        masked = key[:2] + '••••'
    else:
        masked = f'{key[:4]}••••••••{key[-4:]}'
    return {
        'configured': True,
        'masked': masked,
        'env_var': 'GEMINI_API_KEY',
    }


def get_or_create_architect_config() -> AiAgentConfig:
    """Load the singleton 'architect' AiAgentConfig row, creating defaults if missing."""
    cfg = AiAgentConfig.query.filter_by(slug=ARCHITECT_SLUG).first()
    if cfg is not None:
        return cfg

    cfg = AiAgentConfig(
        slug=ARCHITECT_SLUG,
        is_enabled=True,
        display_name='AI არქიტექტორი',
        welcome_message=DEFAULT_WELCOME_MESSAGE,
        system_prompt=DEFAULT_SYSTEM_PROMPT,
        render_style_prompt=DEFAULT_RENDER_STYLE_PROMPT,
        chat_model=CHAT_MODEL_CATALOG[0]['id'],
        image_model=IMAGE_MODEL_CATALOG[0]['id'],
        temperature=0.5,
        max_output_tokens=2048,
        image_aspect_ratio='16:9',
        image_size='1K',
        daily_limit=1,
    )
    db.session.add(cfg)
    db.session.commit()
    return cfg


def serialize_architect_config(cfg: AiAgentConfig, for_admin: bool = False) -> dict:
    api_status = get_api_key_status()
    base = {
        'slug': cfg.slug,
        'is_enabled': bool(cfg.is_enabled),
        'display_name': cfg.display_name or 'AI არქიტექტორი',
        'has_api_key': api_status['configured'],
    }
    if not for_admin:
        return base

    base.update({
        'welcome_message': cfg.welcome_message or DEFAULT_WELCOME_MESSAGE,
        'system_prompt': cfg.system_prompt or DEFAULT_SYSTEM_PROMPT,
        'render_style_prompt': cfg.render_style_prompt or DEFAULT_RENDER_STYLE_PROMPT,
        'chat_model': cfg.chat_model or CHAT_MODEL_CATALOG[0]['id'],
        'image_model': cfg.image_model or IMAGE_MODEL_CATALOG[0]['id'],
        'temperature': float(cfg.temperature if cfg.temperature is not None else 0.5),
        'max_output_tokens': int(cfg.max_output_tokens or 2048),
        'image_aspect_ratio': cfg.image_aspect_ratio or '16:9',
        'image_size': cfg.image_size or '1K',
        'daily_limit': int(cfg.daily_limit if cfg.daily_limit is not None else 1),
        'updated_at': cfg.updated_at.isoformat() if cfg.updated_at else None,
        'api_key_status': api_status,
        'chat_models': CHAT_MODEL_CATALOG,
        'image_models': IMAGE_MODEL_CATALOG,
        'aspect_ratios': list(ALLOWED_ASPECT_RATIOS),
        'image_sizes': list(ALLOWED_IMAGE_SIZES),
        'defaults': {
            'welcome_message': DEFAULT_WELCOME_MESSAGE,
            'system_prompt': DEFAULT_SYSTEM_PROMPT,
            'render_style_prompt': DEFAULT_RENDER_STYLE_PROMPT,
            'chat_model': CHAT_MODEL_CATALOG[0]['id'],
            'image_model': IMAGE_MODEL_CATALOG[0]['id'],
        },
    })
    return base


def format_welcome_message(template_text: str, user) -> str:
    raw = (template_text or DEFAULT_WELCOME_MESSAGE).strip() or DEFAULT_WELCOME_MESSAGE
    first = (getattr(user, 'first_name', None) or '').strip()
    name = first or (user.display_name() if hasattr(user, 'display_name') else 'მეგობარო')
    return raw.replace('{name}', name)


def get_genai_client():
    """Instantiate the official Google GenAI SDK client."""
    api_key = get_gemini_api_key()
    if not api_key:
        raise AiArchitectError(
            'Gemini API გასაღები (GEMINI_API_KEY) ჯერ არ არის დამატებული სერვერის .env ფაილში.',
            status_code=503,
        )
    try:
        from google import genai
    except ImportError as exc:
        raise AiArchitectError(
            'google-genai ბიბლიოთეკა არ არის დაყენებული სერვერზე.',
            status_code=503,
        ) from exc
    return genai.Client(api_key=api_key)


def _translate_gemini_exception(exc: Exception) -> AiArchitectError:
    """Convert raw Gemini / HTTP errors into clean, actionable Georgian messages."""
    raw = str(exc or '')
    low = raw.lower()
    if 'api_key' in low or 'api key' in low or 'unauthenticated' in low or '401' in low or '403' in low:
        return AiArchitectError(
            'Gemini API გასაღები არასწორია ან არ აქვს წვდომა არჩეულ მოდელზე.',
            status_code=502,
        )
    if '429' in low or 'quota' in low or 'resource_exhausted' in low or 'rate limit' in low:
        return AiArchitectError(
            'Gemini API-ის ლიმიტი დროებით ამოიწურა — სცადეთ რამდენიმე წამში ან შეამოწმეთ კვოტა.',
            status_code=429,
        )
    if '404' in low or 'not found' in low or 'unsupported model' in low:
        return AiArchitectError(
            'ადმინ პანელში არჩეული Gemini მოდელი ვერ მოიძებნა ან მიუწვდომელია — შეამოწმეთ მოდელის სახელი.',
            status_code=502,
        )
    if 'timeout' in low or 'timed out' in low:
        return AiArchitectError(
            'AI სერვერის პასუხს დიდი დრო დასჭირდა — გთხოვთ სცადოთ თავიდან.',
            status_code=504,
        )
    return AiArchitectError(
        'AI სერვისთან დაკავშირება დროებით ვერ მოხერხდა. გთხოვთ სცადოთ თავიდან.',
        status_code=502,
    )


def _extract_json_object(raw_text: str) -> dict:
    """Parse strict or fenced JSON from model output safely."""
    text = (raw_text or '').strip()
    if not text:
        return {}
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else {}
    except ValueError:
        pass

    # Strip ```json ... ``` fences if any model includes them
    fence_match = re.search(r'```(?:json)?\s*(\{.*?\})\s*```', text, re.DOTALL)
    if fence_match:
        try:
            parsed = json.loads(fence_match.group(1))
            return parsed if isinstance(parsed, dict) else {}
        except ValueError:
            pass

    start = text.find('{')
    end = text.rfind('}')
    if start != -1 and end > start:
        try:
            parsed = json.loads(text[start:end + 1])
            return parsed if isinstance(parsed, dict) else {}
        except ValueError:
            pass
    return {}


def _extract_interaction_text(interaction) -> str:
    text = getattr(interaction, 'output_text', None)
    if isinstance(text, str) and text.strip():
        return text.strip()
    steps = getattr(interaction, 'steps', None) or []
    parts = []
    for step in steps:
        outputs = getattr(step, 'outputs', None) or []
        for out in outputs:
            out_txt = getattr(out, 'text', None)
            if isinstance(out_txt, str) and out_txt.strip():
                parts.append(out_txt.strip())
    return '\n'.join(parts).strip()


def _extract_interaction_image_bytes(interaction) -> bytes | None:
    out_img = getattr(interaction, 'output_image', None)
    if out_img is not None:
        raw_data = getattr(out_img, 'data', None)
        if isinstance(raw_data, (bytes, bytearray)):
            return bytes(raw_data)
        if isinstance(raw_data, str) and raw_data.strip():
            return base64.b64decode(raw_data)

    # Fallback check across steps if output_image shortcut wasn't populated
    steps = getattr(interaction, 'steps', None) or []
    for step in steps:
        outputs = getattr(step, 'outputs', None) or []
        for out in outputs:
            if getattr(out, 'type', None) == 'image':
                raw_data = getattr(out, 'data', None)
                if isinstance(raw_data, (bytes, bytearray)):
                    return bytes(raw_data)
                if isinstance(raw_data, str) and raw_data.strip():
                    return base64.b64decode(raw_data)
    return None


# ===== Structured JSON Schemas =====
INTERVIEW_RESPONSE_SCHEMA = {
    'type': 'object',
    'properties': {
        'reply_ka': {
            'type': 'string',
            'description': 'Natural polite Georgian response and next 1-2 focused questions.',
        },
        'project_title_ka': {
            'type': 'string',
            'description': 'Short Georgian house project title once basic info is known.',
        },
        'brief': {
            'type': 'object',
            'properties': {key: {'type': 'string'} for key in BRIEF_FIELD_KEYS},
        },
        'missing_topics': {
            'type': 'array',
            'items': {'type': 'string'},
        },
        'progress_pct': {
            'type': 'integer',
            'minimum': 0,
            'maximum': 100,
        },
        'ready_to_generate': {
            'type': 'boolean',
        },
        'quick_replies': {
            'type': 'array',
            'items': {'type': 'string'},
            'description': '2 to 4 short clickable Georgian answer suggestions for the current question.',
        },
    },
    'required': ['reply_ka', 'brief', 'progress_pct', 'ready_to_generate', 'quick_replies'],
}


CONCEPT_SPEC_SCHEMA = {
    'type': 'object',
    'properties': {
        'title_ka': {'type': 'string'},
        'summary_ka': {'type': 'string'},
        'massing_en': {
            'type': 'string',
            'description': (
                'Exact shared architectural DNA of the single building: footprint shape (L-shape/stepped/etc.), '
                'exact floor count, roof geometry & color, facade material palette, window frame style, '
                'and terrain slope direction.'
            ),
        },
        'render_1_prompt_en': {
            'type': 'string',
            'description': 'Detailed photorealistic front/street 3/4 exterior perspective prompt in English matching the exact floorplan.',
        },
        'render_2_prompt_en': {
            'type': 'string',
            'description': 'Detailed rear/garden/terrace 3/4 exterior perspective prompt in English of the EXACT same building.',
        },
        'floorplans': {
            'type': 'array',
            'items': {
                'type': 'object',
                'properties': {
                    'floor': {'type': 'integer'},
                    'title': {'type': 'string'},
                    'overall_width_m': {'type': 'number'},
                    'overall_depth_m': {'type': 'number'},
                    'total_area_sqm': {'type': 'number'},
                    'entrance_side': {
                        'type': 'string',
                        'enum': ['bottom', 'top', 'left', 'right'],
                    },
                    'blind_walls': {
                        'type': 'array',
                        'items': {'type': 'string', 'enum': ['bottom', 'top', 'left', 'right']},
                    },
                    'rooms': {
                        'type': 'array',
                        'items': {
                            'type': 'object',
                            'properties': {
                                'name': {'type': 'string'},
                                'area_sqm': {'type': 'number'},
                                'zone': {
                                    'type': 'string',
                                    'enum': sorted(VALID_ROOM_ZONES),
                                },
                                'x': {'type': 'number'},
                                'y': {'type': 'number'},
                                'w': {'type': 'number'},
                                'h': {'type': 'number'},
                            },
                            'required': ['name', 'area_sqm', 'zone', 'x', 'y', 'w', 'h'],
                        },
                    },
                },
                'required': ['floor', 'title', 'overall_width_m', 'overall_depth_m', 'total_area_sqm', 'rooms'],
            },
        },
    },
    'required': ['title_ka', 'summary_ka', 'massing_en', 'render_1_prompt_en', 'render_2_prompt_en', 'floorplans'],
}


def _merge_brief(existing: dict, incoming: dict) -> dict:
    merged = {}
    for key in BRIEF_FIELD_KEYS:
        val = ''
        if isinstance(incoming, dict) and incoming.get(key) is not None:
            cand = str(incoming.get(key)).strip()
            if cand and cand.lower() not in {'null', 'none', 'n/a', '-', '—'}:
                val = cand[:180]
        if not val and isinstance(existing, dict) and existing.get(key):
            val = str(existing.get(key)).strip()[:180]
        if val:
            merged[key] = val
    return merged


def _build_transcript_prompt(messages: list[dict], existing_brief: dict) -> str:
    lines = []
    if existing_brief:
        lines.append('უკვე შეგროვებული ბრიფი:')
        for k, v in existing_brief.items():
            lines.append(f'- {k}: {v}')
        lines.append('')
    lines.append('დიალოგის ისტორია:')
    # Keep last 24 messages to bound context cleanly
    for msg in messages[-24:]:
        role_label = 'კლიენტი' if msg.get('role') == 'user' else 'AI არქიტექტორი'
        content = str(msg.get('content') or '').strip()
        if content:
            lines.append(f'{role_label}: {content}')
    lines.append('')
    lines.append(
        'დააბრუნე მხოლოდ ვალიდური JSON სქემის მიხედვით (`reply_ka`, `project_title_ka`, '
        '`brief`, `missing_topics`, `progress_pct`, `ready_to_generate`, `quick_replies`).'
    )
    return '\n'.join(lines)


def run_architect_chat_turn(
    cfg: AiAgentConfig,
    messages: list[dict],
    existing_brief: dict,
) -> dict:
    """Execute one structured architectural interview turn with Gemini."""
    client = get_genai_client()
    prompt_input = _build_transcript_prompt(messages, existing_brief)
    system_instruction = (cfg.system_prompt or DEFAULT_SYSTEM_PROMPT).strip()
    model_id = (cfg.chat_model or CHAT_MODEL_CATALOG[0]['id']).strip()
    temperature = max(0.0, min(1.5, float(cfg.temperature if cfg.temperature is not None else 0.5)))
    max_tokens = max(256, min(8192, int(cfg.max_output_tokens or 2048)))

    try:
        interaction = client.interactions.create(
            model=model_id,
            system_instruction=system_instruction,
            input=prompt_input,
            generation_config={
                'temperature': temperature,
                'max_output_tokens': max_tokens,
            },
            response_format={
                'type': 'text',
                'mime_type': 'application/json',
                'schema': INTERVIEW_RESPONSE_SCHEMA,
            },
            timeout=45.0,
        )
    except AiArchitectError:
        raise
    except Exception as exc:
        logger.exception('Gemini architect interview call failed (model=%s)', model_id)
        raise _translate_gemini_exception(exc) from exc

    raw_text = _extract_interaction_text(interaction)
    parsed = _extract_json_object(raw_text)

    reply_ka = str(parsed.get('reply_ka') or '').strip()
    if not reply_ka:
        # Graceful fallback if model returned plain text instead of JSON
        reply_ka = raw_text[:1500] if raw_text else 'გთხოვთ მომწეროთ დამატებითი დეტალები თქვენი მიწის ნაკვეთის ან სასურველი სახლის შესახებ.'

    merged_brief = _merge_brief(existing_brief, parsed.get('brief') or {})
    filled_count = len(merged_brief)
    inferred_progress = min(100, int(round((filled_count / 14.0) * 100)))
    raw_progress = parsed.get('progress_pct')
    if isinstance(raw_progress, (int, float)):
        progress_pct = max(inferred_progress, min(100, int(round(raw_progress))))
    else:
        progress_pct = inferred_progress

    ready = bool(parsed.get('ready_to_generate'))
    if filled_count >= 14:
        ready = True
    if ready and progress_pct < 90:
        progress_pct = 95

    quick_replies = []
    if isinstance(parsed.get('quick_replies'), list):
        for qr in parsed['quick_replies']:
            txt = str(qr or '').strip()[:60]
            if txt and txt not in quick_replies:
                quick_replies.append(txt)
            if len(quick_replies) >= 4:
                break

    project_title_ka = str(parsed.get('project_title_ka') or '').strip()[:180]
    if not project_title_ka:
        parts = [merged_brief.get('სტილი'), merged_brief.get('სართულიანობა და სარდაფი'), merged_brief.get('ლოკაცია')]
        clean_parts = [p for p in parts if p]
        project_title_ka = (' · '.join(clean_parts[:2]))[:180] if clean_parts else 'ახალი სახლის პროექტი'

    missing_topics = []
    if isinstance(parsed.get('missing_topics'), list):
        missing_topics = [str(m).strip()[:80] for m in parsed['missing_topics'] if str(m or '').strip()][:6]

    return {
        'reply_ka': reply_ka,
        'project_title_ka': project_title_ka,
        'brief': merged_brief,
        'missing_topics': missing_topics,
        'progress_pct': progress_pct,
        'ready_to_generate': ready,
        'quick_replies': quick_replies,
        'interaction_id': str(getattr(interaction, 'id', '') or ''),
        'model': model_id,
    }


# ===== Schematic Floorplan Geometry Sanitizer & Auto-Layout =====
def _boxes_overlap(a: dict, b: dict, tol: float = 1.5) -> bool:
    return not (
        a['x'] + a['w'] <= b['x'] + tol
        or b['x'] + b['w'] <= a['x'] + tol
        or a['y'] + a['h'] <= b['y'] + tol
        or b['y'] + b['h'] <= a['y'] + tol
    )


def _geometry_is_clean(rooms: list[dict]) -> bool:
    if not rooms:
        return False
    total_box_area = 0.0
    for r in rooms:
        x, y, w, h = r['x'], r['y'], r['w'], r['h']
        if w < 8 or h < 8 or x < -0.5 or y < -0.5 or (x + w) > 100.5 or (y + h) > 100.5:
            return False
        total_box_area += w * h
    # Allow authentic non-rectangular architectural silhouettes (L-shape, stepped, U-shape: 48%..100%)
    if total_box_area < 4800 or total_box_area > 10800:
        return False
    for i in range(len(rooms)):
        for j in range(i + 1, len(rooms)):
            if _boxes_overlap(rooms[i], rooms[j]):
                return False
    return True


def _architectural_layout_rooms(rooms: list[dict], floor_num: int) -> list[dict]:
    """Compose an L-shaped / stepped architectural layout when model coordinates fail validation."""
    outdoor = [r for r in rooms if r['zone'] in {'terrace', 'pool'}]
    indoor = [r for r in rooms if r['zone'] not in {'terrace', 'pool'}]

    if not indoor:
        _bsp_tile_rooms(rooms, 0.0, 0.0, 100.0, 100.0)
        return rooms

    # Group indoor rooms into architectural wings:
    # - Garden/top wing: living, kitchen
    # - Front/street wing (bottom): hall/stairs, garage, office/bedrooms, bath, utility
    day_zones = [r for r in indoor if r['zone'] in {'living', 'kitchen'}]
    core_zones = [r for r in indoor if r['zone'] in {'hall', 'stairs'}]
    night_zones = [r for r in indoor if r['zone'] not in {'living', 'kitchen', 'hall', 'stairs'}]

    # Ground floor with terrace/pool gets an authentic L-shaped stepped silhouette!
    if floor_num == 1 and outdoor:
        # Top-left: main living/kitchen pavilion; Top-right: open terrace (and pool if requested)
        # Bottom full-width (or stepped): entrance hall/stairs + bedrooms/bath/garage
        front_h = 44.0 if (night_zones or core_zones) else 0.0
        back_h = 100.0 - front_h

        if day_zones:
            day_w = 64.0
            _bsp_tile_rooms(day_zones, 0.0, 0.0, day_w, back_h)
            _bsp_tile_rooms(outdoor, day_w, 0.0, 100.0 - day_w, back_h)
        else:
            _bsp_tile_rooms(outdoor, 64.0, 0.0, 36.0, back_h)
            if night_zones:
                _bsp_tile_rooms(night_zones[:2], 0.0, 0.0, 64.0, back_h)
                night_zones = night_zones[2:]

        if front_h > 0:
            # Slight architectural entrance recess on bottom-right if no garage so silhouette steps cleanly
            has_garage = any(r['zone'] == 'garage' for r in night_zones)
            front_w = 100.0 if has_garage else 92.0
            if core_zones and night_zones:
                core_w = max(22.0, min(32.0, front_w * 0.28))
                # Split night zones left & right of central entry hall
                left_n = night_zones[:max(1, len(night_zones) // 2)]
                right_n = night_zones[max(1, len(night_zones) // 2):]
                if right_n:
                    left_w = (front_w - core_w) * 0.52
                    _bsp_tile_rooms(left_n, 0.0, back_h, left_w, front_h)
                    _bsp_tile_rooms(core_zones, left_w, back_h, core_w, front_h)
                    _bsp_tile_rooms(right_n, left_w + core_w, back_h, front_w - left_w - core_w, front_h)
                else:
                    _bsp_tile_rooms(core_zones, 0.0, back_h, core_w, front_h)
                    _bsp_tile_rooms(left_n, core_w, back_h, front_w - core_w, front_h)
            else:
                _bsp_tile_rooms(core_zones + night_zones, 0.0, back_h, front_w, front_h)
        return indoor + outdoor

    # Upper floors / basement: stepped architectural volume (recessed balcony corner on Floor 2+)
    if floor_num >= 2 and len(indoor) >= 3:
        # Leave a clean architectural terrace/balcony setback on top-right when no explicit outdoor box
        if outdoor:
            _bsp_tile_rooms(outdoor, 68.0, 0.0, 32.0, 38.0)
            # L-shaped upper floor wrapping around balcony
            top_left = indoor[:max(1, len(indoor) // 2)]
            bottom_rest = indoor[max(1, len(indoor) // 2):]
            _bsp_tile_rooms(top_left, 0.0, 0.0, 68.0, 44.0)
            _bsp_tile_rooms(bottom_rest, 0.0, 44.0, 100.0, 56.0)
            return indoor + outdoor
        # Subtle L-shape step on upper floor
        top_rooms = indoor[:max(1, len(indoor) // 2)]
        bot_rooms = indoor[max(1, len(indoor) // 2):]
        _bsp_tile_rooms(top_rooms, 0.0, 0.0, 84.0, 48.0)
        _bsp_tile_rooms(bot_rooms, 0.0, 48.0, 100.0, 52.0)
        return indoor

    zone_order = {'living': 0, 'kitchen': 1, 'terrace': 2, 'pool': 3, 'hall': 4, 'stairs': 5, 'bedroom': 6, 'office': 7, 'bath': 8, 'utility': 9, 'basement': 10, 'garage': 11}
    ordered = sorted(rooms, key=lambda r: (zone_order.get(r['zone'], 12), -r['area_sqm']))
    _bsp_tile_rooms(ordered, 0.0, 0.0, 100.0, 100.0)
    return ordered


def _bsp_tile_rooms(rooms: list[dict], x: float, y: float, w: float, h: float) -> None:
    """Recursively partition a footprint rectangle proportionally to room areas."""
    if not rooms:
        return
    if len(rooms) == 1:
        rooms[0]['x'] = round(x, 2)
        rooms[0]['y'] = round(y, 2)
        rooms[0]['w'] = round(w, 2)
        rooms[0]['h'] = round(h, 2)
        return

    weights = [max(4.0, float(r.get('area_sqm') or 12.0)) for r in rooms]
    total = sum(weights)
    half = total / 2.0
    acc = 0.0
    split_idx = 1
    best_diff = float('inf')
    for idx in range(1, len(rooms)):
        acc += weights[idx - 1]
        diff = abs(acc - half)
        if diff < best_diff:
            best_diff = diff
            split_idx = idx

    left_rooms = rooms[:split_idx]
    right_rooms = rooms[split_idx:]
    ratio = sum(weights[:split_idx]) / total
    ratio = max(0.22, min(0.78, ratio))

    if w >= h:
        w1 = w * ratio
        _bsp_tile_rooms(left_rooms, x, y, w1, h)
        _bsp_tile_rooms(right_rooms, x + w1, y, w - w1, h)
    else:
        h1 = h * ratio
        _bsp_tile_rooms(left_rooms, x, y, w, h1)
        _bsp_tile_rooms(right_rooms, x, y + h1, w, h - h1)


def sanitize_floorplans(raw_floorplans, brief: dict) -> list[dict]:
    """Validate and guarantee crisp schematic floorplans with overall dimensions & room areas."""
    floors_in = raw_floorplans if isinstance(raw_floorplans, list) else []
    sanitized = []

    for idx, fp in enumerate(floors_in[:6]):
        if not isinstance(fp, dict):
            continue
        raw_floor = fp.get('floor')
        try:
            floor_num = int(raw_floor) if raw_floor is not None else (idx + 1)
        except (TypeError, ValueError):
            floor_num = idx + 1
        title = str(fp.get('title') or '').strip()
        if not title:
            title = {
                -1: 'სარდაფის სართული',
                0: 'ცოკოლის სართული',
                1: 'პირველი სართული',
                2: 'მეორე სართული',
                3: 'მესამე სართული',
            }.get(floor_num, f'სართული {floor_num}')

        try:
            width_m = round(max(5.0, min(40.0, float(fp.get('overall_width_m') or 12.0))), 1)
        except (TypeError, ValueError):
            width_m = 12.0
        try:
            depth_m = round(max(4.5, min(35.0, float(fp.get('overall_depth_m') or 9.5))), 1)
        except (TypeError, ValueError):
            depth_m = 9.5

        rooms_clean = []
        for r in (fp.get('rooms') or [])[:14]:
            if not isinstance(r, dict):
                continue
            r_name = str(r.get('name') or '').strip()[:60]
            if not r_name:
                continue
            try:
                area_sqm = round(max(2.0, min(300.0, float(r.get('area_sqm') or 14.0))), 1)
            except (TypeError, ValueError):
                area_sqm = 14.0
            zone = str(r.get('zone') or 'living').strip().lower()
            if zone not in VALID_ROOM_ZONES:
                zone = 'living'
            try:
                rx = float(r.get('x', 0))
                ry = float(r.get('y', 0))
                rw = float(r.get('w', 0))
                rh = float(r.get('h', 0))
            except (TypeError, ValueError):
                rx = ry = rw = rh = 0.0
            rooms_clean.append({
                'name': r_name,
                'area_sqm': area_sqm,
                'zone': zone,
                'x': round(rx, 2),
                'y': round(ry, 2),
                'w': round(rw, 2),
                'h': round(rh, 2),
            })

        if not rooms_clean:
            if floor_num <= 0:
                rooms_clean = [
                    {'name': 'სათავსო / მარანი', 'area_sqm': 28.0, 'zone': 'basement', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'საქვაბე და ტექნიკური ოთახი', 'area_sqm': 14.0, 'zone': 'utility', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'ჰოლი და კიბე', 'area_sqm': 14.0, 'zone': 'hall', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'სამრეცხაო / გასართობი ზონა', 'area_sqm': 20.0, 'zone': 'basement', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                ]
            elif floor_num == 1:
                rooms_clean = [
                    {'name': 'მისაღები და სასადილო', 'area_sqm': 36.0, 'zone': 'living', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'სამზარეულო', 'area_sqm': 16.0, 'zone': 'kitchen', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'ჰოლი და კიბე', 'area_sqm': 14.0, 'zone': 'hall', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'საძინებელი / კაბინეტი', 'area_sqm': 15.0, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'სველი წერტილი', 'area_sqm': 7.0, 'zone': 'bath', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'ტერასა', 'area_sqm': 18.0, 'zone': 'terrace', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                ]
            else:
                rooms_clean = [
                    {'name': 'მთავარი საძინებელი', 'area_sqm': 22.0, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'საძინებელი 2', 'area_sqm': 16.0, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'საძინებელი 3', 'area_sqm': 15.0, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'ჰოლი', 'area_sqm': 12.0, 'zone': 'hall', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                    {'name': 'სააბაზანო', 'area_sqm': 9.0, 'zone': 'bath', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
                ]

        if not _geometry_is_clean(rooms_clean):
            rooms_clean = _architectural_layout_rooms(rooms_clean, floor_num)

        entrance_side = str(fp.get('entrance_side') or 'bottom').strip().lower()
        if entrance_side not in {'bottom', 'top', 'left', 'right'}:
            entrance_side = 'bottom'
        raw_blind = fp.get('blind_walls')
        blind_walls = [
            str(side).strip().lower()
            for side in (raw_blind if isinstance(raw_blind, list) else [])
            if str(side).strip().lower() in {'bottom', 'top', 'left', 'right'}
        ]

        indoor_sum = round(sum(r['area_sqm'] for r in rooms_clean if r['zone'] != 'pool'), 1)
        try:
            reported_total = float(fp.get('total_area_sqm') or 0)
        except (TypeError, ValueError):
            reported_total = 0.0
        total_area = round(reported_total if reported_total >= indoor_sum * 0.8 else indoor_sum, 1)

        sanitized.append({
            'floor': floor_num,
            'title': title,
            'overall_width_m': width_m,
            'overall_depth_m': depth_m,
            'total_area_sqm': total_area,
            'area': total_area,  # Backward compatibility with existing UI readers
            'entrance_side': entrance_side,
            'blind_walls': blind_walls,
            'rooms': rooms_clean,
        })

    if not sanitized:
        # Ensure at least one valid floorplan even if model returned an empty array
        fallback_rooms = [
            {'name': 'მისაღები და სასადილო', 'area_sqm': 38.0, 'zone': 'living', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
            {'name': 'სამზარეულო', 'area_sqm': 16.0, 'zone': 'kitchen', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
            {'name': 'საძინებელი 1', 'area_sqm': 18.0, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
            {'name': 'საძინებელი 2', 'area_sqm': 15.0, 'zone': 'bedroom', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
            {'name': 'ჰოლი', 'area_sqm': 12.0, 'zone': 'hall', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
            {'name': 'სველი წერტილი', 'area_sqm': 8.0, 'zone': 'bath', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
            {'name': 'ტერასა', 'area_sqm': 18.0, 'zone': 'terrace', 'x': 0, 'y': 0, 'w': 0, 'h': 0},
        ]
        _bsp_tile_rooms(fallback_rooms, 0.0, 0.0, 100.0, 100.0)
        sanitized.append({
            'floor': 1,
            'title': 'პირველი სართული',
            'overall_width_m': 12.8,
            'overall_depth_m': 9.8,
            'total_area_sqm': 125.0,
            'area': 125.0,
            'rooms': fallback_rooms,
        })

    sanitized.sort(key=lambda item: item['floor'])
    multi_floor = len(sanitized) > 1
    for item in sanitized:
        item['has_stairs'] = multi_floor
    return sanitized


def _zone_en(zone: str) -> str:
    return {
        'living': 'living & dining room with large panoramic glazing',
        'kitchen': 'kitchen with glazing',
        'bedroom': 'bedroom with architectural windows',
        'bath': 'bathroom with compact frosted window',
        'hall': 'main entrance foyer & staircase core',
        'stairs': 'architectural staircase volume',
        'terrace': 'open recessed timber-deck terrace',
        'utility': 'utility zone',
        'garage': 'built-in garage with dark sectional overhead door',
        'office': 'home office with architectural window',
        'basement': 'lower basement/plinth level',
        'pool': 'outdoor rectangular swimming pool beside the terrace',
    }.get(zone, zone)


def _build_plan_facade_lock(floorplans: list[dict], brief: dict) -> tuple[str, str]:
    """Deterministically compile front & rear facade constraints from the finalized floorplans.

    This locks Render #1 (street/front 3/4) and Render #2 (garden/rear 3/4) to the EXACT
    floor count, room positions, terrace/pool placement, garage side, and blind walls drawn on the plans.
    """
    if not floorplans:
        return '', ''

    has_basement = any(fp.get('floor', 1) <= 0 for fp in floorplans)
    above_ground = [fp for fp in floorplans if fp.get('floor', 1) >= 1]
    stories_count = max(1, len(above_ground))

    front_lines = [
        f'STRICT PLAN-TO-RENDER COHERENCE CONTRACT ({stories_count}-story above ground'
        + (', plus visible lower plinth/basement level' if has_basement else '')
        + '):',
    ]
    rear_lines = [
        f'STRICT PLAN-TO-RENDER COHERENCE CONTRACT ({stories_count}-story above ground'
        + (', plus lower plinth/basement level' if has_basement else '')
        + '):',
    ]

    for fp in floorplans:
        f_num = fp.get('floor', 1)
        f_label = 'Basement/Plinth Level' if f_num <= 0 else f'Floor {f_num}'
        w_m = fp.get('overall_width_m', 12)
        d_m = fp.get('overall_depth_m', 9.5)
        rooms = fp.get('rooms') or []
        blind = set(fp.get('blind_walls') or [])

        # Front (street, y + h >= 85) rooms ordered left -> right
        front_rooms = sorted(
            [r for r in rooms if (r.get('y', 0) + r.get('h', 0)) >= 82],
            key=lambda r: r.get('x', 0),
        )
        # Rear (garden, y <= 18) rooms ordered left -> right
        rear_rooms = sorted(
            [r for r in rooms if r.get('y', 0) <= 18],
            key=lambda r: r.get('x', 0),
        )

        if front_rooms:
            desc = '; '.join(
                f"{'left' if r['x'] < 30 else ('center' if r['x'] < 62 else 'right')}: {_zone_en(r['zone'])}"
                for r in front_rooms
            )
            front_lines.append(f'- {f_label} ({w_m}m x {d_m}m) street facade left-to-right: {desc}.')

        if rear_rooms:
            desc = '; '.join(
                f"{'left' if r['x'] < 30 else ('center' if r['x'] < 62 else 'right')}: {_zone_en(r['zone'])}"
                for r in rear_rooms
            )
            rear_lines.append(f'- {f_label} ({w_m}m x {d_m}m) rear garden facade left-to-right: {desc}.')

        if blind:
            blind_str = ', '.join(sorted(blind))
            note = f'- {f_label} architectural regulation constraint: {blind_str} side facade MUST be a completely solid windowless blind wall (no windows).'
            front_lines.append(note)
            rear_lines.append(note)

    # Carry roof, slope, pool, style explicitly from client brief
    brief_extras = []
    if brief.get('სახურავი'):
        brief_extras.append(f"Roof type: {brief['სახურავი']}")
    if brief.get('ქანობი და დონეთა სხვაობა'):
        brief_extras.append(f"Site terrain/slope: {brief['ქანობი და დონეთა სხვაობა']}")
    if brief.get('სტილი'):
        brief_extras.append(f"Architectural style: {brief['სტილი']}")
    if brief.get('აუზი'):
        brief_extras.append(f"Pool requirement: {brief['აუზი']}")
    if brief.get('ავტოფარეხი'):
        brief_extras.append(f"Garage requirement: {brief['ავტოფარეხი']}")
    if brief_extras:
        extra_str = ' | '.join(brief_extras)
        front_lines.append(f'- Exact client specifications: {extra_str}.')
        rear_lines.append(f'- Exact client specifications: {extra_str}.')

    return ' '.join(front_lines), ' '.join(rear_lines)


def save_generated_render_bytes(image_bytes: bytes, upload_root: str) -> str:
    """Validate and re-encode generated render bytes as JPEG inside static/uploads/generated/."""
    if not image_bytes:
        raise AiArchitectError('სურათის მონაცემები ცარიელია.', status_code=502)

    generated_dir = os.path.join(upload_root, 'generated')
    os.makedirs(generated_dir, exist_ok=True)
    filename = f"ai_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:8]}.jpg"
    full_path = os.path.join(generated_dir, filename)

    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(BytesIO(image_bytes)) as img:
                img.load()
                rgb = img.convert('RGB')
                try:
                    rgb.save(full_path, format='JPEG', quality=90, optimize=True)
                finally:
                    rgb.close()
    except Exception as exc:
        if os.path.exists(full_path):
            try:
                os.remove(full_path)
            except OSError:
                pass
        logger.exception('Failed to sanitize AI generated image')
        raise AiArchitectError('დაგენერირებული რენდერის შენახვა ვერ მოხერხდა.', status_code=500) from exc

    return f'static/uploads/generated/{filename}'


def _generate_render_bytes(
    client,
    image_model: str,
    prompt_text: str,
    aspect_ratio: str,
    image_size: str,
    reference_jpeg_bytes: bytes | None = None,
) -> bytes:
    """Call Gemini Nano Banana image model via Interactions API."""
    response_format = {
        'type': 'image',
        'aspect_ratio': aspect_ratio if aspect_ratio in ALLOWED_ASPECT_RATIOS else '16:9',
        'image_size': image_size if image_size in ALLOWED_IMAGE_SIZES else '1K',
    }

    if reference_jpeg_bytes:
        multimodal_input = [
            {'type': 'text', 'text': prompt_text},
            {
                'type': 'image',
                'data': base64.b64encode(reference_jpeg_bytes).decode('utf-8'),
                'mime_type': 'image/jpeg',
            },
        ]
        try:
            interaction = client.interactions.create(
                model=image_model,
                input=multimodal_input,
                response_format=response_format,
                timeout=90.0,
            )
            img_bytes = _extract_interaction_image_bytes(interaction)
            if img_bytes:
                return img_bytes
        except Exception as exc:
            logger.warning(
                'Reference-conditioned render failed on %s (%s); falling back to text-only prompt',
                image_model,
                exc,
            )

    try:
        interaction = client.interactions.create(
            model=image_model,
            input=prompt_text,
            response_format=response_format,
            timeout=90.0,
        )
    except Exception as exc:
        logger.exception('Gemini image generation failed (model=%s)', image_model)
        raise _translate_gemini_exception(exc) from exc

    img_bytes = _extract_interaction_image_bytes(interaction)
    if not img_bytes:
        raise AiArchitectError(
            'რენდერის მოდელმა სურათი ვერ დააბრუნა. სცადეთ თავიდან ან შეამოწმეთ სურათის მოდელი ადმინ პანელში.',
            status_code=502,
        )
    return img_bytes


def generate_house_concept(
    cfg: AiAgentConfig,
    messages: list[dict],
    brief: dict,
    upload_root: str,
) -> dict:
    """Generate full architectural concept: summary + 2 consistent renders + schematic floorplans."""
    client = get_genai_client()
    chat_model = (cfg.chat_model or CHAT_MODEL_CATALOG[0]['id']).strip()
    image_model = (cfg.image_model or IMAGE_MODEL_CATALOG[0]['id']).strip()
    aspect_ratio = cfg.image_aspect_ratio if cfg.image_aspect_ratio in ALLOWED_ASPECT_RATIOS else '16:9'
    image_size = cfg.image_size if cfg.image_size in ALLOWED_IMAGE_SIZES else '1K'
    style_prompt = (cfg.render_style_prompt or DEFAULT_RENDER_STYLE_PROMPT).strip()

    # Step 1: Generate structured architectural concept spec + floorplans JSON
    brief_lines = '\n'.join(f'- {k}: {v}' for k, v in (brief or {}).items()) or '- კლიენტის ზოგადი საცხოვრებელი სახლის მოთხოვნა'
    recent_dialogue = '\n'.join(
        f"{'კლიენტი' if m.get('role') == 'user' else 'არქიტექტორი'}: {str(m.get('content') or '').strip()}"
        for m in (messages or [])[-16:]
        if str(m.get('content') or '').strip()
    )

    concept_prompt = f"""შექმენი სრული არქიტექტურული ესკიზური კონცეფცია კლიენტის მოთხოვნის მიხედვით.

კლიენტის შეგროვებული ბრიფი:
{brief_lines}

დიალოგის შეჯამება:
{recent_dialogue}

აუცილებელი წესები (უმაღლესი არქიტექტურული ხარისხი და 100%-იანი თავსებადობა გეგმებსა და რენდერებს შორის):
1. `title_ka`: მოკლე, გამომხატველი ქართული სათაური (მაგ. „თანამედროვე 2-სართულიანი ვილა საგურამოში — 210 მ²“).
2. `summary_ka`: 2–4 წინადადებიანი ქართული არქიტექტურული აღწერა — ახსენე მოქმედი დადგენილება (№14-39 თბილისისთვის ყრუ სამეზობლო კედლით, ან №261 თბილისის გარეთ 3მ დაშორებით), სახლის ფორმა, ქანობზე მორგება, ზონირება, აუზი/ავტოფარეხი და ფასადის მასალები.
3. `massing_en`: ინგლისურ ენაზე ერთიანი არქიტექტურული დნმ, რომელიც ზუსტად ერთმანეთს აბამს გეგმას, Render 1-ს და Render 2-ს: შენობის ზუსტი ფორმა (L-shape / stepped / cantilever), სართულების ზუსტი რაოდენობა (მათ შორის სარდაფი/ცოკოლი თუ არის), სახურავის ზუსტი გეომეტრია, ფასადის მასალების პალიტრა, ფანჯრების ჩარჩოების ფერი და ქანობის მიმართულება.
4. `render_1_prompt_en`: ინგლისურ ენაზე მაღალი კლასის არქიტექტურული რენდერის პრომპტი — წინა 3/4 ხედი ქუჩის/შესასვლელის მხრიდან (`y=100`). ზუსტად იმეორებს `massing_en`-ს და `floorplans`-ის წინა ფასადის განლაგებას (შესასვლელი, ავტოფარეხი, სართულიანობა, სახურავი, ქანობი, ყრუ კედლები). სტილი: {style_prompt}
5. `render_2_prompt_en`: ინგლისურ ენაზე იმავე შენობის უკანა/ეზოს/ტერასის მხრიდან (`y=0`) 3/4 რენდერის პრომპტი — ზუსტად იგივე შენობა, იგივე მასალები, სახურავი, სართულიანობა და ფორმა; ზუსტად ემთხვევა `floorplans`-ის უკანა ფასადს (მისაღების ვიტრაჟები, ტერასა, აუზი თუ მოთხოვნილია).
6. `floorplans`: შექმენი რეალური არქიტექტურული ესკიზური გეგმა **ყველა სართულისთვის**, რომელიც 100%-ით თავსებადია რენდერებთან:
   - ნუ დახატავ ყველა სახლს ერთგვაროვან მოსაწყენ მართკუთხედად! შექმენი რეალური არქიტექტურული სილუეტი (მაგ. L-ფორმა, შეწეული შესასვლელი ვერანდა, კუთხის ტერასა, აივნის შეწევა მე-2 სართულზე) — ოთახებმა შეიძლება შეავსონ 100×100 ჩარჩოს 60%–95%, რომ სახლს ჰქონდეს ნამდვილი არქიტექტურული ფორმა.
   - ქვედა მხარე (`y=100`, `entrance_side: "bottom"`) იყოს ქუჩის/შესასვლელის მხარე; ზედა მხარე (`y=0`) — ეზოს/ბაღის/ტერასის მხარე.
   - მეორე სართული კონსტრუქციულად იდგეს პირველი სართულის დახურულ კონტურზე (არ დაფრინავდეს აუზის ან ღია ეზოს თავზე).
   - თუ №14-39 დადგენილებით სახლი სამეზობლო მიჯნაზე ზის ყრუ კედლით, მიუთითე `blind_walls` (მაგ. `["left"]` ან `["right"]`), რომ იმ ფასადზე ფანჯრები არ დაიხატოს არც გეგმაზე და არც რენდერში.
   - თუ 2+ სართულია ან სარდაფია (`floor: -1`), აუცილებლად გამოყავი `ჰოლი და კიბე` (`zone: "hall"` ან `zone: "stairs"`) ყველა სართულზე ერთსა და იმავე პოზიციაზე (`x, y`), რათა კიბე ვერტიკალურად ემთხვეოდეს სართულებს შორის; ყველა საძინებელს და სველ წერტილს ჰქონდეს პირდაპირი საერთო კედელი ჰოლთან/დერეფანთან (საძინებელი არ უნდა გადიოდეს სააბაზანოს გავლით).
   - თუ კლიენტმა აუზი მოითხოვა, პირველ სართულზე ტერასის გვერდით დაამატე `აუზი` (`zone: "pool"`). თუ ჩაშენებული ავტოფარეხია, დაამატე ქუჩის მხარეს (`y` ქვედა მხარეს) `zone: "garage"`.
   - გარე გაბარიტული ზომები (`overall_width_m`, `overall_depth_m`) აუცილებლად უნდა ჯდებოდეს ნაკვეთის ზომებში მოქმედი დადგენილების დაშორებების გათვალისწინებით (№261: ყველა სამეზობლო მხრიდან ≥3მ დაშორება; №14-39: სამეზობლო მიჯნაზე დაჯდომა დასაშვებია ყრუ კედლით).
   - ყოველ ოთახს ჰქონდეს ქართული დასახელება (`name`), ფართობი (`area_sqm`), ზონა (`zone`), და გადაუფარავი `x, y, w, h` კოორდინატები (0..100 შკალაზე)."""

    try:
        spec_interaction = client.interactions.create(
            model=chat_model,
            system_instruction=(
                'You are a senior Georgian architect producing structured schematic house concepts '
                'and photorealistic architectural render prompts. Output strictly valid JSON matching the schema.'
            ),
            input=concept_prompt,
            generation_config={
                'temperature': 0.45,
                'max_output_tokens': 3200,
            },
            response_format={
                'type': 'text',
                'mime_type': 'application/json',
                'schema': CONCEPT_SPEC_SCHEMA,
            },
            timeout=60.0,
        )
    except AiArchitectError:
        raise
    except Exception as exc:
        logger.exception('Gemini concept specification generation failed (model=%s)', chat_model)
        raise _translate_gemini_exception(exc) from exc

    spec = _extract_json_object(_extract_interaction_text(spec_interaction))
    title_ka = str(spec.get('title_ka') or '').strip()[:210] or 'AI სახლის კონცეფცია'
    summary_ka = str(spec.get('summary_ka') or '').strip()[:2500]
    massing_en = str(spec.get('massing_en') or '').strip()
    floorplans = sanitize_floorplans(spec.get('floorplans'), brief)

    # Deterministically bind Render #1 & Render #2 to the EXACT sanitized floorplans!
    front_lock, rear_lock = _build_plan_facade_lock(floorplans, brief)

    render_1_prompt = str(spec.get('render_1_prompt_en') or '').strip()
    if not render_1_prompt:
        render_1_prompt = (
            f'Front 3/4 street-side architectural perspective of a bespoke private residence. {brief_lines}.'
        )
    render_1_parts = [render_1_prompt]
    if massing_en:
        render_1_parts.append(f'UNIFIED BUILDING MASSING & MATERIALS: {massing_en}')
    if front_lock:
        render_1_parts.append(front_lock)
    if style_prompt and style_prompt[:40].lower() not in render_1_prompt.lower():
        render_1_parts.append(style_prompt)
    render_1_prompt = ' '.join(render_1_parts)

    render_2_prompt = str(spec.get('render_2_prompt_en') or '').strip()
    if not render_2_prompt:
        render_2_prompt = (
            'Rear garden and terrace 3/4 architectural exterior perspective of the EXACT SAME building.'
        )
    render_2_parts = [
        'CRITICAL ARCHITECTURAL CONSISTENCY: This is the rear/garden 3/4 elevation of the EXACT SAME house shown in the reference image. '
        'Preserve 100% identical roof form, story count, wall materials, colors, window mullion system, proportions, and Georgian landscape context.',
        render_2_prompt,
    ]
    if massing_en:
        render_2_parts.append(f'UNIFIED BUILDING MASSING & MATERIALS: {massing_en}')
    if rear_lock:
        render_2_parts.append(rear_lock)
    if style_prompt and style_prompt[:40].lower() not in render_2_prompt.lower():
        render_2_parts.append(style_prompt)
    render_2_prompt = ' '.join(render_2_parts)

    # Step 2: Generate Render #1 and Render #2 (using Render #1 as visual reference!)
    render_1_bytes = _generate_render_bytes(
        client=client,
        image_model=image_model,
        prompt_text=render_1_prompt,
        aspect_ratio=aspect_ratio,
        image_size=image_size,
        reference_jpeg_bytes=None,
    )
    render_1_url = save_generated_render_bytes(render_1_bytes, upload_root)

    # Read back sanitized JPEG bytes for clean multimodal reference in Render #2
    ref_jpeg_path = os.path.join(upload_root, 'generated', os.path.basename(render_1_url))
    with open(ref_jpeg_path, 'rb') as fh:
        sanitized_r1_bytes = fh.read()

    try:
        render_2_bytes = _generate_render_bytes(
            client=client,
            image_model=image_model,
            prompt_text=render_2_prompt,
            aspect_ratio=aspect_ratio,
            image_size=image_size,
            reference_jpeg_bytes=sanitized_r1_bytes,
        )
        render_2_url = save_generated_render_bytes(render_2_bytes, upload_root)
    except Exception:
        # Clean up Render #1 if Render #2 fails completely so no orphaned files remain
        try:
            if os.path.exists(ref_jpeg_path):
                os.remove(ref_jpeg_path)
        except OSError:
            pass
        raise

    return {
        'title': title_ka,
        'ai_summary': summary_ka,
        'render_1_url': render_1_url,
        'render_2_url': render_2_url,
        'floorplans': floorplans,
        'models_used': {
            'chat_model': chat_model,
            'image_model': image_model,
        },
    }


def test_gemini_connection(cfg: AiAgentConfig) -> dict:
    """Ping the configured Gemini chat model to verify API key & latency."""
    client = get_genai_client()
    model_id = (cfg.chat_model or CHAT_MODEL_CATALOG[0]['id']).strip()
    started = time.perf_counter()
    try:
        interaction = client.interactions.create(
            model=model_id,
            input='უპასუხე მხოლოდ ერთი სიტყვით: OK',
            generation_config={'temperature': 0.0, 'max_output_tokens': 16},
            timeout=20.0,
        )
    except Exception as exc:
        logger.warning('Gemini connection test failed (model=%s): %s', model_id, exc)
        raise _translate_gemini_exception(exc) from exc

    elapsed_ms = int(round((time.perf_counter() - started) * 1000))
    reply = _extract_interaction_text(interaction)
    return {
        'ok': True,
        'model': model_id,
        'latency_ms': elapsed_ms,
        'reply_preview': reply[:80] or 'OK',
    }
