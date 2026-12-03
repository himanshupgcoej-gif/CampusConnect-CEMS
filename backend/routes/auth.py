
from flask import Blueprint, request, jsonify, current_app, g
from werkzeug.security import generate_password_hash, check_password_hash
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from functools import wraps

import psycopg2
import re
import hashlib
import hmac
import secrets
import uuid
import io
import base64

from PIL import Image, ImageDraw, ImageFont, ImageFilter

from database import get_connection


# =====================================================
# BLUEPRINT AND CONFIGURATION
# =====================================================

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

TOKEN_SALT = "cems-auth-token"
TOKEN_MAX_AGE = 86400  # 24 hours

ALLOWED_ROLES = ("Student", "Organizer", "Admin")

CAPTCHA_EXPIRY_MINUTES = 5


# =====================================================
# NUMBER IMAGE CAPTCHA - IMAGE GENERATION
# =====================================================


def generate_captcha_image(captcha_text):

    width = 300
    height = 95

    image = Image.new(
        "RGB",
        (width, height),
        "#f0edfa"
    )

    draw = ImageDraw.Draw(image)

    # Load a large bold font
    font = None

    font_paths = [
        "DejaVuSans-Bold.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf"
    ]

    for font_path in font_paths:
        try:
            font = ImageFont.truetype(font_path, 58)
            break
        except OSError:
            continue

    if font is None:
        font = ImageFont.load_default()

    # Add subtle background noise
    for _ in range(35):

        x = secrets.randbelow(width)
        y = secrets.randbelow(height)

        draw.point(
            (x, y),
            fill="#c9c0df"
        )

    # Draw five large, clearly visible digits
    digit_width = width // 5

    for index, digit in enumerate(captcha_text):

        bbox = draw.textbbox(
            (0, 0),
            digit,
            font=font
        )

        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]

        x = (
            index * digit_width
            + (digit_width - text_width) // 2
        )

        y = (
            (height - text_height) // 2
            - bbox[1]
        )

        draw.text(
            (x, y),
            digit,
            font=font,
            fill="#241443",
            stroke_width=1,
            stroke_fill="#241443"
        )

    # Convert image into Base64
    image_buffer = io.BytesIO()

    image.save(
        image_buffer,
        format="PNG"
    )

    image_base64 = base64.b64encode(
        image_buffer.getvalue()
    ).decode("utf-8")

    return image_base64



# =====================================================
# CAPTCHA ANSWER HASH GENERATION
# =====================================================

def generate_captcha_hash(captcha_id, answer):

    secret = current_app.config["SECRET_KEY"]

    if isinstance(secret, bytes):
        secret_bytes = secret
    else:
        secret_bytes = str(secret).encode("utf-8")

    message = f"{captcha_id}:{answer}".encode("utf-8")

    return hmac.new(
        secret_bytes,
        message,
        hashlib.sha256
    ).hexdigest()


# =====================================================
# GENERATE CAPTCHA API
# GET /api/auth/captcha
# =====================================================

@auth_bp.route("/captcha", methods=["GET"])
def generate_captcha():

    conn = get_connection()

    if conn is None:
        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:

        cursor = conn.cursor()

        # Remove expired CAPTCHA challenges
        cursor.execute("""
            DELETE FROM public.captcha_challenges
            WHERE expires_at < NOW()
        """)

        # Generate exactly five random digits
        captcha_text = "".join(
            str(secrets.randbelow(10))
            for _ in range(5)
        )

        captcha_id = str(uuid.uuid4())

        # Generate secure answer hash
        answer_hash = generate_captcha_hash(
            captcha_id,
            captcha_text
        )

        # Generate CAPTCHA image
        captcha_image = generate_captcha_image(
            captcha_text
        )

        # Store CAPTCHA challenge in database
        cursor.execute("""
            INSERT INTO public.captcha_challenges
                (
                    challenge_id,
                    answer_hash,
                    expires_at
                )
            VALUES (
                %s,
                %s,
                NOW() + INTERVAL '5 minutes'
            )
        """, (
            captcha_id,
            answer_hash
        ))

        conn.commit()

        return jsonify({

            "success": True,

            "captcha_id": captcha_id,

            "captcha_image": (
                "data:image/png;base64," + captcha_image
            ),

            "expires_in": 300

        }), 200

    except Exception as e:

        conn.rollback()

        current_app.logger.error(
            "CAPTCHA generation error: %s", e
        )

        return jsonify({
            "success": False,
            "message": "Unable to generate CAPTCHA."
        }), 500

    finally:
        conn.close()


# =====================================================
# VERIFY NUMBER IMAGE CAPTCHA
# =====================================================

def verify_number_captcha(data):

    captcha_id = data.get("captcha_id")
    captcha_answer = data.get("captcha_answer")

    if not isinstance(captcha_id, str):

        return False, (jsonify({
            "success": False,
            "message": "Please complete the CAPTCHA."
        }), 400)

    if not isinstance(captcha_answer, str):

        return False, (jsonify({
            "success": False,
            "message": "Please enter the CAPTCHA numbers."
        }), 400)

    captcha_answer = captcha_answer.strip()

    if not re.fullmatch(r"\d{5}", captcha_answer):

        return False, (jsonify({
            "success": False,
            "message": "Please enter exactly 5 digits."
        }), 400)

    try:

        captcha_id = str(uuid.UUID(captcha_id))

    except (ValueError, AttributeError):

        return False, (jsonify({
            "success": False,
            "message": "Invalid CAPTCHA. Refresh and try again."
        }), 400)

    conn = get_connection()

    if conn is None:

        return False, (jsonify({
            "success": False,
            "message": "CAPTCHA service is unavailable."
        }), 503)

    try:

        cursor = conn.cursor()

        # Atomically consume the CAPTCHA.
        # Expired and previously used challenges are rejected.
        cursor.execute("""
            UPDATE public.captcha_challenges

            SET used_at = NOW()

            WHERE challenge_id = %s
              AND used_at IS NULL
              AND expires_at > NOW()

            RETURNING answer_hash
        """, (captcha_id,))

        result = cursor.fetchone()

        conn.commit()

        if not result:

            return False, (jsonify({
                "success": False,
                "message": (
                    "CAPTCHA expired or already used. "
                    "Please refresh and try again."
                )
            }), 400)

        expected_hash = generate_captcha_hash(
            captcha_id,
            captcha_answer
        )

        if not hmac.compare_digest(
            result[0],
            expected_hash
        ):

            return False, (jsonify({
                "success": False,
                "message": (
                    "Incorrect CAPTCHA. Please try again."
                )
            }), 400)

        return True, None

    except Exception as e:

        conn.rollback()

        current_app.logger.error(
            "CAPTCHA verification error: %s", e
        )

        return False, (jsonify({
            "success": False,
            "message": "CAPTCHA verification failed."
        }), 503)

    finally:
        conn.close()


# =====================================================
# COMMON VALIDATION HELPERS
# =====================================================

def validate_name(value, field_name="Full name", maximum=100):

    if not isinstance(value, str):
        return f"{field_name} is required."

    value = value.strip()

    if not value or len(value) > maximum:
        return f"{field_name} must contain 1 to {maximum} characters."

    return None


def validate_email(email):

    if not isinstance(email, str):
        return "A valid email address is required."

    email = email.strip().lower()

    if len(email) > 150 or not re.fullmatch(
        r"[^@\s]+@[^@\s]+\.[^@\s]+",
        email
    ):
        return "Please enter a valid email address."

    return None


def validate_password(password):

    if not isinstance(password, str):
        return "Password is required."

    if len(password) < 8 or len(password) > 128:
        return "Password must contain 8 to 128 characters."

    return None


def validate_optional_phone(phone):

    if phone is None:
        return None, None

    if not isinstance(phone, str):
        return None, "Phone must be text."

    phone = phone.strip()

    if not phone:
        return None, None

    if len(phone) > 15:
        return None, "Phone number cannot exceed 15 characters."

    return phone, None


# =====================================================
# TOKEN GENERATION
# =====================================================

def create_token(user_id):

    serializer = URLSafeTimedSerializer(
        current_app.config["SECRET_KEY"],
        salt=TOKEN_SALT
    )

    return serializer.dumps({
        "user_id": user_id
    })


# =====================================================
# AUTHENTICATION DECORATOR
# =====================================================

def auth_required(func):

    @wraps(func)
    def decorated(*args, **kwargs):

        auth_header = request.headers.get("Authorization", "")

        if not auth_header.startswith("Bearer "):

            return jsonify({
                "success": False,
                "message": "Authentication token is required."
            }), 401

        token = auth_header.split(" ", 1)[1].strip()

        if not token:

            return jsonify({
                "success": False,
                "message": "Invalid authentication token."
            }), 401

        try:

            serializer = URLSafeTimedSerializer(
                current_app.config["SECRET_KEY"],
                salt=TOKEN_SALT
            )

            data = serializer.loads(
                token,
                max_age=TOKEN_MAX_AGE
            )

            user_id = data.get("user_id")

        except SignatureExpired:

            return jsonify({
                "success": False,
                "message": "Token expired. Please login again."
            }), 401

        except (BadSignature, AttributeError):

            return jsonify({
                "success": False,
                "message": "Invalid authentication token."
            }), 401

        if user_id is None:

            return jsonify({
                "success": False,
                "message": "Invalid authentication token."
            }), 401

        conn = get_connection()

        if conn is None:

            return jsonify({
                "success": False,
                "message": "Database connection failed."
            }), 500

        try:

            cursor = conn.cursor()

            cursor.execute("""
                SELECT
                    user_id,
                    full_name,
                    email,
                    role,
                    is_active,
                    approval_status,
                    prn,
                    department,
                    organization_name,
                    designation
                FROM public.users
                WHERE user_id = %s
            """, (user_id,))

            user = cursor.fetchone()

            if not user or not user[4]:

                return jsonify({
                    "success": False,
                    "message": "Account not found or inactive."
                }), 401

            role = user[3]
            approval_status = user[5] or "Approved"

            if role == "Organizer" and approval_status != "Approved":

                return jsonify({
                    "success": False,
                    "message": (
                        "Your Organizer account is not approved. "
                        "Please contact the administrator."
                    )
                }), 403

            g.current_user = {

                "user_id": user[0],
                "full_name": user[1],
                "email": user[2],
                "role": role,
                "prn": user[6],
                "department": user[7],
                "organization_name": user[8],
                "designation": user[9],
                "approval_status": approval_status

            }

        except psycopg2.Error as e:

            current_app.logger.error(
                "Authentication database error: %s", e
            )

            return jsonify({
                "success": False,
                "message": "Unable to verify account."
            }), 500

        finally:
            conn.close()

        return func(*args, **kwargs)

    return decorated


# =====================================================
# ROLE-BASED AUTHORIZATION DECORATOR
# =====================================================

def role_required(*roles):

    def decorator(func):

        @wraps(func)
        @auth_required
        def decorated(*args, **kwargs):

            current_role = g.current_user["role"]

            if current_role not in roles:

                return jsonify({
                    "success": False,
                    "message": (
                        "You do not have permission to access this resource."
                    )
                }), 403

            return func(*args, **kwargs)

        return decorated

    return decorator


# =====================================================
# STUDENT REGISTRATION
# POST /api/auth/register
# =====================================================

@auth_bp.route("/register", methods=["POST"])
def register():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):

        return jsonify({
            "success": False,
            "message": "Please provide valid JSON data."
        }), 400

    # Verify CAPTCHA
    captcha_valid, captcha_error = verify_number_captcha(data)

    if not captcha_valid:
        return captcha_error

    full_name = data.get("full_name")
    email = data.get("email")
    password = data.get("password")
    prn = data.get("prn")
    department = data.get("department")
    phone = data.get("phone")

    error = validate_name(full_name)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    error = validate_email(email)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    error = validate_password(password)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    if not isinstance(prn, str):

        return jsonify({
            "success": False,
            "message": "Student PRN is required."
        }), 400

    prn = prn.strip()

    if not re.fullmatch(r"[A-Za-z0-9/-]{1,30}", prn):

        return jsonify({
            "success": False,
            "message": "Please enter a valid PRN."
        }), 400

    error = validate_name(
        department,
        "Department",
        100
    )

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    department = department.strip()
    full_name = full_name.strip()
    email = email.strip().lower()

    phone, error = validate_optional_phone(phone)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    password_hash = generate_password_hash(password)

    conn = get_connection()

    if conn is None:

        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:

        cursor = conn.cursor()

        cursor.execute("""
            INSERT INTO public.users
                (
                    full_name,
                    email,
                    password_hash,
                    phone,
                    prn,
                    department,
                    role,
                    approval_status
                )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING user_id
        """, (
            full_name,
            email,
            password_hash,
            phone,
            prn,
            department,
            "Student",
            "Approved"
        ))

        user_id = cursor.fetchone()[0]

        conn.commit()

        token = create_token(user_id)

        return jsonify({

            "success": True,

            "message": "Student registered successfully.",

            "user": {
                "user_id": user_id,
                "full_name": full_name,
                "email": email,
                "phone": phone,
                "prn": prn,
                "department": department,
                "role": "Student",
                "approval_status": "Approved"
            },

            "token": token

        }), 201

    except psycopg2.IntegrityError:

        conn.rollback()

        return jsonify({
            "success": False,
            "message": "This email or PRN is already registered."
        }), 409

    except psycopg2.Error as e:

        conn.rollback()

        current_app.logger.error(
            "Student registration database error: %s", e
        )

        return jsonify({
            "success": False,
            "message": (
                "Student registration failed due to a database error."
            )
        }), 500

    finally:
        conn.close()


# =====================================================
# ORGANIZER SELF-REGISTRATION
# POST /api/auth/organizer-register
# =====================================================

@auth_bp.route("/organizer-register", methods=["POST"])
def organizer_register():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):

        return jsonify({
            "success": False,
            "message": "Please provide valid JSON data."
        }), 400

    # Verify CAPTCHA
    captcha_valid, captcha_error = verify_number_captcha(data)

    if not captcha_valid:
        return captcha_error

    full_name = data.get("full_name")
    email = data.get("email")
    password = data.get("password")
    organization_name = data.get("organization_name")
    designation = data.get("designation")
    phone = data.get("phone")

    error = validate_name(full_name)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    error = validate_email(email)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    error = validate_password(password)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    error = validate_name(
        organization_name,
        "Organization name",
        150
    )

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    error = validate_name(
        designation,
        "Designation",
        100
    )

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    full_name = full_name.strip()
    email = email.strip().lower()
    organization_name = organization_name.strip()
    designation = designation.strip()

    phone, error = validate_optional_phone(phone)

    if error:
        return jsonify({
            "success": False,
            "message": error
        }), 400

    password_hash = generate_password_hash(password)

    conn = get_connection()

    if conn is None:

        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:

        cursor = conn.cursor()

        cursor.execute("""
            INSERT INTO public.users
                (
                    full_name,
                    email,
                    password_hash,
                    phone,
                    organization_name,
                    designation,
                    role,
                    approval_status,
                    is_active
                )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING user_id
        """, (
            full_name,
            email,
            password_hash,
            phone,
            organization_name,
            designation,
            "Organizer",
            "Pending",
            True
        ))

        user_id = cursor.fetchone()[0]

        conn.commit()

        return jsonify({

            "success": True,

            "message": (
                "Organizer registration submitted successfully. "
                "Your account is awaiting administrator approval."
            ),

            "user": {
                "user_id": user_id,
                "full_name": full_name,
                "email": email,
                "role": "Organizer",
                "approval_status": "Pending"
            }

        }), 201

    except psycopg2.IntegrityError:

        conn.rollback()

        return jsonify({
            "success": False,
            "message": "This email is already registered."
        }), 409

    except psycopg2.Error as e:

        conn.rollback()

        current_app.logger.error(
            "Organizer registration database error: %s", e
        )

        return jsonify({
            "success": False,
            "message": (
                "Organizer registration failed due to a database error."
            )
        }), 500

    finally:
        conn.close()


# =====================================================
# USER LOGIN
# POST /api/auth/login
# =====================================================

@auth_bp.route("/login", methods=["POST"])
def login():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):

        return jsonify({
            "success": False,
            "message": "Please provide valid JSON data."
        }), 400

    # Verify CAPTCHA
    captcha_valid, captcha_error = verify_number_captcha(data)

    if not captcha_valid:
        return captcha_error

    email = data.get("email")
    password = data.get("password")

    if not isinstance(email, str) or not isinstance(password, str):

        return jsonify({
            "success": False,
            "message": "Email and password are required."
        }), 400

    email = email.strip().lower()

    if not email or len(email) > 150 or not password:

        return jsonify({
            "success": False,
            "message": "Invalid email or password."
        }), 400

    conn = get_connection()

    if conn is None:

        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:

        cursor = conn.cursor()

        cursor.execute("""
            SELECT
                user_id,
                full_name,
                email,
                password_hash,
                role,
                is_active,
                approval_status,
                prn,
                department,
                organization_name,
                designation
            FROM public.users
            WHERE email = %s
        """, (email,))

        user = cursor.fetchone()

        if not user:

            return jsonify({
                "success": False,
                "message": "Invalid email or password."
            }), 401

        if not user[5]:

            return jsonify({
                "success": False,
                "message": (
                    "Your account is inactive. Contact administrator."
                )
            }), 403

        if user[4] not in ALLOWED_ROLES:

            return jsonify({
                "success": False,
                "message": "Invalid account role."
            }), 403

        if not check_password_hash(user[3], password):

            return jsonify({
                "success": False,
                "message": "Invalid email or password."
            }), 401

        approval_status = user[6] or "Approved"

        if user[4] == "Organizer" and approval_status != "Approved":

            if approval_status == "Pending":

                message = (
                    "Your Organizer registration is pending Admin approval."
                )

            else:

                message = (
                    "Your Organizer registration was rejected. "
                    "Please contact the administrator."
                )

            return jsonify({
                "success": False,
                "message": message,
                "approval_status": approval_status
            }), 403

        token = create_token(user[0])

        return jsonify({

            "success": True,

            "message": "Login successful.",

            "user": {
                "user_id": user[0],
                "full_name": user[1],
                "email": user[2],
                "role": user[4],
                "prn": user[7],
                "department": user[8],
                "organization_name": user[9],
                "designation": user[10],
                "approval_status": approval_status
            },

            "token": token

        }), 200

    except psycopg2.Error as e:

        current_app.logger.error(
            "Login database error: %s", e
        )

        return jsonify({
            "success": False,
            "message": "Login failed due to a database error."
        }), 500

    finally:
        conn.close()


# =====================================================
# CURRENT USER PROFILE
# GET /api/auth/me
# =====================================================

@auth_bp.route("/me", methods=["GET"])
@auth_required
def get_profile():

    return jsonify({

        "success": True,

        "user": g.current_user

    }), 200
