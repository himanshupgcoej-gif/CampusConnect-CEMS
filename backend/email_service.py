
import os
import smtplib
import html
import json
import urllib.request
import urllib.error

from dotenv import load_dotenv
from pathlib import Path
from email.message import EmailMessage
from email.utils import formataddr


# ==========================================
# ENVIRONMENT CONFIGURATION
# ==========================================

# Load environment variables from backend/.env
load_dotenv(Path(__file__).resolve().parent / ".env")


# ==========================================
# DATE/TIME FORMATTER
# ==========================================

def format_event_datetime(value):
    """Format an event date/time for email display."""

    if not value:
        return "Not specified"

    try:
        return value.strftime("%d %B %Y, %I:%M %p")
    except (AttributeError, ValueError):
        return str(value)


# ==========================================
# GOOGLE APPS SCRIPT EMAIL PROVIDER
# ==========================================

def send_email_apps_script(to_email, subject, plain_body, html_body):
    """Send email through Google Apps Script HTTPS API."""

    script_url = os.getenv("APPS_SCRIPT_EMAIL_URL")
    api_token = os.getenv("APPS_SCRIPT_EMAIL_TOKEN")

    if not script_url or not api_token:
        print("Email Error: Apps Script URL or token is missing.")
        return False

    if not to_email:
        print("Email Error: Recipient email is missing.")
        return False

    try:
        payload = {
            "token": api_token,
            "to_email": to_email,
            "subject": subject,
            "plain_body": plain_body,
            "html_body": html_body
        }

        request_data = json.dumps(payload).encode("utf-8")

        request = urllib.request.Request(
            script_url,
            data=request_data,
            headers={
                "Content-Type": "application/json"
            },
            method="POST"
        )

        # Google Apps Script may redirect its response.
        # urllib follows the redirect automatically.
        with urllib.request.urlopen(request, timeout=30) as response:
            response_data = response.read().decode("utf-8")
            result = json.loads(response_data)

        if result.get("success") is True:
            print(f"Email sent successfully to {to_email}")
            return True

        print(
            "Apps Script Email Error:",
            result.get("message", "Unknown error")
        )
        return False

    except urllib.error.HTTPError as e:
        print("Apps Script HTTP Error:", e.code)
        return False

    except urllib.error.URLError as e:
        print("Apps Script Connection Error:", e.reason)
        return False

    except (json.JSONDecodeError, ValueError):
        print("Apps Script Error: Invalid response received.")
        return False

    except Exception as e:
        print("Apps Script Email Error:", e)
        return False


# ==========================================
# GMAIL SMTP EMAIL PROVIDER
# ==========================================

def send_email_smtp(to_email, subject, plain_body, html_body):
    """Send email using Gmail SMTP."""

    smtp_email = os.getenv("SMTP_EMAIL")
    smtp_password = os.getenv("SMTP_PASSWORD")
    smtp_server = os.getenv("SMTP_SERVER", "smtp.gmail.com")

    try:
        smtp_port = int(os.getenv("SMTP_PORT", "587"))

        if not smtp_email or not smtp_password:
            print("Email Error: SMTP_EMAIL or SMTP_PASSWORD is missing.")
            return False

        if not to_email:
            print("Email Error: Recipient email is missing.")
            return False

        message = EmailMessage()
        message["Subject"] = subject
        message["From"] = formataddr(("CampusConnect", smtp_email))
        message["To"] = to_email

        message.set_content(plain_body)
        message.add_alternative(html_body, subtype="html")

        if smtp_port == 465:
            with smtplib.SMTP_SSL(
                smtp_server,
                smtp_port,
                timeout=20
            ) as server:
                server.login(smtp_email, smtp_password)
                server.send_message(message)

        else:
            with smtplib.SMTP(
                smtp_server,
                smtp_port,
                timeout=20
            ) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(smtp_email, smtp_password)
                server.send_message(message)

        print(f"Email sent successfully to {to_email}")
        return True

    except Exception as e:
        print("SMTP Email Sending Error:", e)
        return False


# ==========================================
# MAIN EMAIL DISPATCHER
# ==========================================

def send_email(to_email, subject, plain_body, html_body):
    """
    Select email provider using EMAIL_PROVIDER.

    smtp       -> Gmail SMTP
    apps_script -> Google Apps Script HTTPS API
    """

    provider = os.getenv("EMAIL_PROVIDER", "smtp").strip().lower()

    if provider == "apps_script":
        return send_email_apps_script(
            to_email,
            subject,
            plain_body,
            html_body
        )

    if provider == "smtp":
        return send_email_smtp(
            to_email,
            subject,
            plain_body,
            html_body
        )

    print(f"Email Error: Unsupported EMAIL_PROVIDER: {provider}")
    return False


# ==========================================
# REGISTRATION CONFIRMATION EMAIL
# ==========================================

def send_registration_confirmation(
    student_name,
    student_email,
    event_title,
    venue,
    start_at,
    end_at
):
    """Email sent immediately after successful event registration."""

    safe_name = html.escape(student_name or "Student")
    safe_event = html.escape(event_title or "Event")
    safe_venue = html.escape(venue or "Not specified")

    start_text = format_event_datetime(start_at)
    end_text = format_event_datetime(end_at)

    subject = f"Registration Received - {event_title}"

    plain_body = f"""
Hello {student_name},

Your registration for the following CampusConnect event has been submitted successfully.

Event: {event_title}
Venue: {venue or "Not specified"}
Start: {start_text}
End: {end_text}
Registration Status: Pending

Your registration is awaiting approval from the event organizer.

Thank you,
CampusConnect Team
Government College of Engineering Jalgaon
"""

    html_body = f"""
    <html>
    <body style="font-family:Arial,sans-serif;background:#f7f6fc;padding:20px;">
        <div style="max-width:600px;margin:auto;background:#ffffff;
                    border-radius:12px;padding:28px;">
            <h2 style="color:#7652d6;">CampusConnect</h2>

            <h3>Hello {safe_name}!</h3>

            <p>Your event registration has been submitted successfully.</p>

            <div style="background:#f0edfa;padding:18px;border-radius:8px;">
                <h3 style="color:#7652d6;">{safe_event}</h3>
                <p><b>Venue:</b> {safe_venue}</p>
                <p><b>Start:</b> {html.escape(start_text)}</p>
                <p><b>End:</b> {html.escape(end_text)}</p>
                <p><b>Status:</b>
                   <span style="color:#b7791f;">Pending Approval</span>
                </p>
            </div>

            <p>Your registration is awaiting approval from the event organizer.</p>

            <p>Thank you,<br><b>CampusConnect Team</b><br>
            Government College of Engineering Jalgaon</p>
        </div>
    </body>
    </html>
    """

    return send_email(
        student_email,
        subject,
        plain_body,
        html_body
    )


# ==========================================
# REGISTRATION APPROVED EMAIL
# ==========================================

def send_registration_approved(
    student_name,
    student_email,
    event_title,
    venue,
    start_at,
    end_at
):
    """Email sent after an organizer approves a registration."""

    safe_name = html.escape(student_name or "Student")
    safe_event = html.escape(event_title or "Event")
    safe_venue = html.escape(venue or "Not specified")

    start_text = format_event_datetime(start_at)
    end_text = format_event_datetime(end_at)

    subject = f"Registration Approved - {event_title}"

    plain_body = f"""
Hello {student_name},

Great news! Your registration for the following CampusConnect event has been approved.

Event: {event_title}
Venue: {venue or "Not specified"}
Start: {start_text}
End: {end_text}
Registration Status: Approved

We look forward to seeing you at the event!

Thank you,
CampusConnect Team
Government College of Engineering Jalgaon
"""

    html_body = f"""
    <html>
    <body style="font-family:Arial,sans-serif;background:#f7f6fc;padding:20px;">
        <div style="max-width:600px;margin:auto;background:#ffffff;
                    border-radius:12px;padding:28px;">
            <h2 style="color:#7652d6;">CampusConnect</h2>

            <h3>Hello {safe_name}!</h3>

            <p>Congratulations! Your event registration has been approved.</p>

            <div style="background:#f0edfa;padding:18px;border-radius:8px;">
                <h3 style="color:#7652d6;">{safe_event}</h3>
                <p><b>Venue:</b> {safe_venue}</p>
                <p><b>Start:</b> {html.escape(start_text)}</p>
                <p><b>End:</b> {html.escape(end_text)}</p>
                <p><b>Status:</b>
                   <span style="color:#16803c;">Approved</span>
                </p>
            </div>

            <p>We look forward to seeing you at the event!</p>

            <p>Thank you,<br><b>CampusConnect Team</b><br>
            Government College of Engineering Jalgaon</p>
        </div>
    </body>
    </html>
    """

    return send_email(
        student_email,
        subject,
        plain_body,
        html_body
    )
