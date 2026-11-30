
import re

import psycopg2
from flask import Blueprint, request, jsonify, current_app

from database import get_connection
from routes.auth import verify_turnstile


# =====================================================
# BLUEPRINT
# =====================================================

contact_bp = Blueprint(
    "contact",
    __name__,
    url_prefix="/api/contact"
)


# =====================================================
# CONTACT MESSAGE VALIDATION
# =====================================================

def validate_contact_data(data):

    full_name = data.get("full_name")
    email = data.get("email")
    subject = data.get("subject")
    message = data.get("message")

    if not isinstance(full_name, str):
        return None, "Please enter your name."

    full_name = full_name.strip()

    if not 2 <= len(full_name) <= 100:
        return None, "Name must contain 2 to 100 characters."

    if not re.fullmatch(
        r"[\wÀ-ÖØ-öø-ÿ][\wÀ-ÖØ-öø-ÿ\s.'’\-]*",
        full_name,
        flags=re.UNICODE
    ):
        return None, "Please enter a valid name."

    if not isinstance(email, str):
        return None, "Please enter a valid email address."

    email = email.strip().lower()

    if len(email) > 254 or not re.fullmatch(
        r"[^@\s]+@[^@\s]+\.[^@\s]+",
        email
    ):
        return None, "Please enter a valid email address."

    if not isinstance(subject, str):
        return None, "Please select a subject."

    subject = subject.strip()

    if not subject or len(subject) > 150:
        return None, "Please select a valid subject."

    if not isinstance(message, str):
        return None, "Please enter your message."

    message = message.strip()

    if not 10 <= len(message) <= 2000:
        return None, "Message must contain 10 to 2000 characters."

    return {
        "full_name": full_name,
        "email": email,
        "subject": subject,
        "message": message
    }, None


# =====================================================
# SUBMIT CONTACT MESSAGE
# POST /api/contact
# =====================================================

@contact_bp.route("", methods=["POST"])
def submit_contact_message():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "Please provide valid form data."
        }), 400

    # Verify CAPTCHA using the existing authentication helper.
    captcha_valid, captcha_error = verify_turnstile(data)

    if not captcha_valid:
        return captcha_error

    # Validate submitted fields.
    contact_data, validation_error = validate_contact_data(data)

    if validation_error:
        return jsonify({
            "success": False,
            "message": validation_error
        }), 400

    conn = None
    cursor = None

    try:

        conn = get_connection()

        if conn is None:
            return jsonify({
                "success": False,
                "message": "Database connection failed. Please try again."
            }), 500

        cursor = conn.cursor()

        cursor.execute("""
            INSERT INTO public.contact_messages
                (
                    user_id,
                    full_name,
                    email,
                    subject,
                    message,
                    status
                )
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING message_id, created_at
        """, (
            None,
            contact_data["full_name"],
            contact_data["email"],
            contact_data["subject"],
            contact_data["message"],
            "New"
        ))

        saved_message = cursor.fetchone()

        conn.commit()

        current_app.logger.info(
            "Contact message saved successfully. Message ID: %s",
            saved_message[0]
        )

        return jsonify({
            "success": True,
            "message": (
                "Thank you for contacting CampusConnect! "
                "Your message has been submitted successfully."
            ),
            "message_id": saved_message[0],
            "created_at": (
                saved_message[1].isoformat()
                if saved_message[1]
                else None
            )
        }), 201

    except psycopg2.Error:

        if conn:
            conn.rollback()

        current_app.logger.exception(
            "Contact message database error."
        )

        return jsonify({
            "success": False,
            "message": (
                "Unable to submit your message right now. "
                "Please try again later."
            )
        }), 500

    except Exception:

        if conn:
            conn.rollback()

        current_app.logger.exception(
            "Unexpected contact submission error."
        )

        return jsonify({
            "success": False,
            "message": "An unexpected error occurred. Please try again."
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conn:
            conn.close()
