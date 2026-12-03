from datetime import datetime
from flask import Blueprint, request, jsonify, g, send_file
from database import get_connection
from routes.auth import role_required
from email_service import (
    send_registration_confirmation,
    send_registration_approved
)
from io import BytesIO
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo
import psycopg2


registrations_bp = Blueprint(
    "registrations",
    __name__,
    url_prefix="/api/registrations"
)


# =====================================================
# STUDENT: REGISTER FOR AN EVENT
# =====================================================

@registrations_bp.route("/events/<int:event_id>", methods=["POST"])
@role_required("Student")
def register_for_event(event_id):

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
                event_id,
                status,
                registration_deadline,
                capacity,
                start_at,
                event_title,
                venue,
                end_at,
                is_paid,
                registration_fee
            FROM public.events
            WHERE event_id = %s
            FOR UPDATE
        """, (event_id,))

        event = cursor.fetchone()

        if not event:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Event not found."
            }), 404

        event_status = event[1]
        registration_deadline = event[2]
        capacity = event[3]
        event_start = event[4]
        is_paid = bool(event[8])
        registration_fee = float(event[9] or 0)

        if event_status != "Published":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "This event is not open for registration."
            }), 400

        cursor.execute("""
            SELECT NOW() >= %s
        """, (event_start,))

        if cursor.fetchone()[0]:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Registration is closed because this event has already started."
            }), 400

        if registration_deadline is not None:
            cursor.execute("""
                SELECT NOW() <= %s
            """, (registration_deadline,))

            if not cursor.fetchone()[0]:
                conn.rollback()
                return jsonify({
                    "success": False,
                    "message": "Registration deadline has passed."
                }), 400

        student_id = g.current_user["user_id"]

        cursor.execute("""
            SELECT full_name, email
            FROM public.users
            WHERE user_id = %s
        """, (student_id,))

        student = cursor.fetchone()

        if not student:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Student account not found."
            }), 404

        student_name = student[0]
        student_email = student[1]

        cursor.execute("""
            SELECT registration_id
            FROM public.registrations
            WHERE event_id = %s
              AND student_id = %s
        """, (event_id, student_id))

        if cursor.fetchone():
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "You have already registered for this event."
            }), 409

        cursor.execute("""
            SELECT COUNT(*)
            FROM public.registrations
            WHERE event_id = %s
              AND approval_status IN ('Pending', 'Approved')
        """, (event_id,))

        registered_count = cursor.fetchone()[0]

        if registered_count >= capacity:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Sorry, this event is full."
            }), 400

        if is_paid:
            payment_status = "Pending"
            payment_amount = registration_fee
        else:
            payment_status = "Not Required"
            payment_amount = None

        cursor.execute("""
            INSERT INTO public.registrations (
                event_id,
                student_id,
                approval_status,
                attendance_status,
                payment_status,
                payment_amount
            )
            VALUES (%s, %s, 'Pending', 'Not Marked', %s, %s)
            RETURNING
                registration_id,
                registration_date,
                approval_status,
                payment_status,
                payment_amount
        """, (
            event_id,
            student_id,
            payment_status,
            payment_amount
        ))

        registration = cursor.fetchone()

        conn.commit()

        email_sent = send_registration_confirmation(
            student_name=student_name,
            student_email=student_email,
            event_title=event[5],
            venue=event[6],
            start_at=event[4],
            end_at=event[7]
        )

        if is_paid:
            message = (
                "Registration submitted successfully. "
                "Please complete the offline payment. "
                "Your registration will be approved after payment verification."
            )
        else:
            message = "Event registration successful."

        return jsonify({
            "success": True,
            "message": message,
            "email_sent": bool(email_sent),
            "registration": {
                "registration_id": registration[0],
                "event_id": event_id,
                "student_id": student_id,
                "registration_date": registration[1].isoformat(),
                "approval_status": registration[2],
                "payment_status": registration[3],
                "payment_amount": (
                    float(registration[4])
                    if registration[4] is not None
                    else None
                )
            }
        }), 201

    except psycopg2.Error as e:
        conn.rollback()
        print("Registration API Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to register for this event."
        }), 500

    except Exception as e:
        conn.rollback()
        print("Registration Processing Error:", e)

        return jsonify({
            "success": False,
            "message": "Registration processing encountered an error."
        }), 500

    finally:
        conn.close()


# =====================================================
# STUDENT: VIEW MY REGISTRATIONS
# =====================================================

@registrations_bp.route("/my", methods=["GET"])
@role_required("Student")
def get_my_registrations():

    conn = get_connection()

    if conn is None:
        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:
        cursor = conn.cursor()

        student_id = g.current_user["user_id"]

        cursor.execute("""
            SELECT
                r.registration_id,
                r.registration_date,
                r.approval_status,
                r.attendance_status,
                r.payment_status,
                r.payment_amount,
                r.payment_method,
                r.payment_received_at,
                r.payment_notes,
                e.event_id,
                e.event_title,
                e.venue,
                e.start_at,
                e.end_at,
                e.is_paid,
                e.registration_fee,
                c.category_name
            FROM public.registrations r
            JOIN public.events e
                ON r.event_id = e.event_id
            LEFT JOIN public.categories c
                ON e.category_id = c.category_id
            WHERE r.student_id = %s
            ORDER BY r.registration_date DESC
        """, (student_id,))

        rows = cursor.fetchall()

        registrations = []

        for row in rows:
            registrations.append({
                "registration_id": row[0],
                "registration_date": (
                    row[1].isoformat() if row[1] else None
                ),
                "approval_status": row[2],
                "attendance_status": row[3],
                "payment_status": row[4],
                "payment_amount": (
                    float(row[5]) if row[5] is not None else None
                ),
                "payment_method": row[6],
                "payment_received_at": (
                    row[7].isoformat() if row[7] else None
                ),
                "payment_notes": row[8],
                "event": {
                    "event_id": row[9],
                    "event_title": row[10],
                    "venue": row[11],
                    "start_at": row[12].isoformat() if row[12] else None,
                    "end_at": row[13].isoformat() if row[13] else None,
                    "is_paid": bool(row[14]),
                    "registration_fee": float(row[15] or 0),
                    "category_name": row[16]
                }
            })

        return jsonify({
            "success": True,
            "count": len(registrations),
            "registrations": registrations
        }), 200

    except psycopg2.Error as e:
        print("My Registrations API Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to fetch registrations."
        }), 500

    finally:
        conn.close()


# =====================================================
# ORGANIZER / ADMIN: VIEW EVENT REGISTRATIONS
# =====================================================

@registrations_bp.route("/events/<int:event_id>", methods=["GET"])
@role_required("Organizer", "Admin")
def get_event_registrations(event_id):

    conn = get_connection()

    if conn is None:
        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:
        cursor = conn.cursor()
        current_user = g.current_user

        cursor.execute("""
            SELECT organizer_id
            FROM public.events
            WHERE event_id = %s
        """, (event_id,))

        event = cursor.fetchone()

        if not event:
            return jsonify({
                "success": False,
                "message": "Event not found."
            }), 404

        if (
            current_user["role"] != "Admin"
            and event[0] != current_user["user_id"]
        ):
            return jsonify({
                "success": False,
                "message": "You are not authorized to view these registrations."
            }), 403

        cursor.execute("""
            SELECT
                r.registration_id,
                r.registration_date,
                r.approval_status,
                r.attendance_status,
                r.payment_status,
                r.payment_amount,
                r.payment_method,
                r.payment_received_at,
                r.payment_verified_by,
                r.payment_notes,
                u.user_id,
                u.full_name,
                u.email,
                u.phone
            FROM public.registrations r
            JOIN public.users u
                ON r.student_id = u.user_id
            WHERE r.event_id = %s
            ORDER BY r.registration_date DESC
        """, (event_id,))

        rows = cursor.fetchall()

        registrations = []

        for row in rows:
            registrations.append({
                "registration_id": row[0],
                "registration_date": (
                    row[1].isoformat() if row[1] else None
                ),
                "approval_status": row[2],
                "attendance_status": row[3],
                "payment_status": row[4],
                "payment_amount": (
                    float(row[5]) if row[5] is not None else None
                ),
                "payment_method": row[6],
                "payment_received_at": (
                    row[7].isoformat() if row[7] else None
                ),
                "payment_verified_by": row[8],
                "payment_notes": row[9],
                "student": {
                    "user_id": row[10],
                    "full_name": row[11],
                    "email": row[12],
                    "phone": row[13]
                }
            })

        return jsonify({
            "success": True,
            "event_id": event_id,
            "count": len(registrations),
            "registrations": registrations
        }), 200

    except psycopg2.Error as e:
        print("Event Registrations Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to fetch event registrations."
        }), 500

    finally:
        conn.close()


# =====================================================
# ORGANIZER / ADMIN: VERIFY OFFLINE PAYMENT
# =====================================================

@registrations_bp.route(
    "/<int:registration_id>/payment",
    methods=["PATCH"]
)
@role_required("Organizer", "Admin")
def update_payment_status(registration_id):

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "Please provide valid JSON data."
        }), 400

    new_payment_status = data.get("payment_status")

    if new_payment_status not in ("Received", "Rejected"):
        return jsonify({
            "success": False,
            "message": "payment_status must be Received or Rejected."
        }), 400

    payment_method = data.get("payment_method")
    payment_notes = data.get("payment_notes")

    if payment_method is not None:
        if not isinstance(payment_method, str) or len(payment_method) > 50:
            return jsonify({
                "success": False,
                "message": "payment_method must be a string of at most 50 characters."
            }), 400

    if payment_notes is not None and not isinstance(payment_notes, str):
        return jsonify({
            "success": False,
            "message": "payment_notes must be a string."
        }), 400

    conn = get_connection()

    if conn is None:
        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:
        cursor = conn.cursor()
        current_user = g.current_user

        cursor.execute("""
            SELECT
                r.registration_id,
                r.payment_status,
                e.organizer_id,
                e.is_paid,
                r.approval_status
            FROM public.registrations r
            JOIN public.events e
                ON r.event_id = e.event_id
            WHERE r.registration_id = %s
            FOR UPDATE OF r
        """, (registration_id,))

        registration = cursor.fetchone()

        if not registration:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Registration not found."
            }), 404

        current_payment_status = registration[1]
        organizer_id = registration[2]
        is_paid = bool(registration[3])
        approval_status = registration[4]

        if (
            current_user["role"] != "Admin"
            and organizer_id != current_user["user_id"]
        ):
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "You are not authorized to verify this payment."
            }), 403

        if not is_paid:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Payment verification is not required for free events."
            }), 400

        if approval_status == "Approved":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Payment cannot be changed after registration approval."
            }), 400

        if current_payment_status == "Received":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "This payment has already been marked as Received."
            }), 400

        if current_payment_status == "Not Required":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "This registration does not require payment."
            }), 400

        cursor.execute("""
            UPDATE public.registrations
            SET
                payment_status = %s,
                payment_method = COALESCE(%s, payment_method),
                payment_received_at = CASE
                    WHEN %s = 'Received' THEN NOW()
                    ELSE NULL
                END,
                payment_verified_by = %s,
                payment_notes = COALESCE(%s, payment_notes)
            WHERE registration_id = %s
            RETURNING
                registration_id,
                payment_status,
                payment_amount,
                payment_method,
                payment_received_at,
                payment_verified_by,
                payment_notes
        """, (
            new_payment_status,
            payment_method,
            new_payment_status,
            current_user["user_id"],
            payment_notes,
            registration_id
        ))

        updated = cursor.fetchone()
        conn.commit()

        return jsonify({
            "success": True,
            "message": (
                "Payment marked as received successfully."
                if new_payment_status == "Received"
                else "Payment marked as rejected."
            ),
            "registration": {
                "registration_id": updated[0],
                "payment_status": updated[1],
                "payment_amount": (
                    float(updated[2]) if updated[2] is not None else None
                ),
                "payment_method": updated[3],
                "payment_received_at": (
                    updated[4].isoformat() if updated[4] else None
                ),
                "payment_verified_by": updated[5],
                "payment_notes": updated[6]
            }
        }), 200

    except psycopg2.Error as e:
        conn.rollback()
        print("Update Payment Status Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to update payment status."
        }), 500

    except Exception as e:
        conn.rollback()
        print("Payment Processing Error:", e)

        return jsonify({
            "success": False,
            "message": "Payment processing encountered an error."
        }), 500

    finally:
        conn.close()


# =====================================================
# ORGANIZER / ADMIN: APPROVE OR REJECT REGISTRATION
# =====================================================

@registrations_bp.route(
    "/<int:registration_id>/status",
    methods=["PATCH"]
)
@role_required("Organizer", "Admin")
def update_registration_status(registration_id):

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "Please provide valid JSON data."
        }), 400

    new_status = data.get("approval_status")

    if new_status not in ("Approved", "Rejected"):
        return jsonify({
            "success": False,
            "message": "approval_status must be Approved or Rejected."
        }), 400

    conn = get_connection()

    if conn is None:
        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:
        cursor = conn.cursor()
        current_user = g.current_user

        cursor.execute("""
            SELECT
                r.registration_id,
                r.approval_status,
                e.organizer_id,
                u.full_name,
                u.email,
                e.event_title,
                e.venue,
                e.start_at,
                e.end_at,
                e.is_paid,
                r.payment_status
            FROM public.registrations r
            JOIN public.events e
                ON r.event_id = e.event_id
            JOIN public.users u
                ON r.student_id = u.user_id
            WHERE r.registration_id = %s
            FOR UPDATE OF r
        """, (registration_id,))

        registration = cursor.fetchone()

        if not registration:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Registration not found."
            }), 404

        current_status = registration[1]
        organizer_id = registration[2]
        is_paid = bool(registration[9])
        payment_status = registration[10]

        if (
            current_user["role"] != "Admin"
            and organizer_id != current_user["user_id"]
        ):
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "You are not authorized to manage this registration."
            }), 403

        if current_status != "Pending":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Only Pending registrations can be updated."
            }), 400

        if (
            new_status == "Approved"
            and is_paid
            and payment_status != "Received"
        ):
            conn.rollback()
            return jsonify({
                "success": False,
                "message": (
                    "Payment must be verified as Received "
                    "before approving this registration."
                ),
                "payment_status": payment_status
            }), 400

        cursor.execute("""
            UPDATE public.registrations
            SET approval_status = %s
            WHERE registration_id = %s
            RETURNING registration_id, approval_status
        """, (new_status, registration_id))

        updated = cursor.fetchone()
        conn.commit()

        email_sent = None

        if new_status == "Approved":
            email_sent = send_registration_approved(
                student_name=registration[3],
                student_email=registration[4],
                event_title=registration[5],
                venue=registration[6],
                start_at=registration[7],
                end_at=registration[8]
            )

        return jsonify({
            "success": True,
            "message": f"Registration {new_status.lower()} successfully.",
            "email_sent": email_sent,
            "registration": {
                "registration_id": updated[0],
                "approval_status": updated[1]
            }
        }), 200

    except psycopg2.Error as e:
        conn.rollback()
        print("Update Registration Status Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to update registration status."
        }), 500

    except Exception as e:
        conn.rollback()
        print("Registration Status Processing Error:", e)

        return jsonify({
            "success": False,
            "message": "Registration status processing encountered an error."
        }), 500

    finally:
        conn.close()


# =====================================================
# ORGANIZER / ADMIN: MARK STUDENT ATTENDANCE
# =====================================================

@registrations_bp.route(
    "/<int:registration_id>/attendance",
    methods=["PATCH"]
)
@role_required("Organizer", "Admin")
def mark_attendance(registration_id):

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "Please provide valid JSON data."
        }), 400

    attendance_status = data.get("attendance_status")

    if attendance_status not in ("Present", "Absent"):
        return jsonify({
            "success": False,
            "message": "attendance_status must be Present or Absent."
        }), 400

    conn = get_connection()

    if conn is None:
        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:
        cursor = conn.cursor()
        current_user = g.current_user

        cursor.execute("""
            SELECT
                r.registration_id,
                r.approval_status,
                e.organizer_id
            FROM public.registrations r
            JOIN public.events e
                ON r.event_id = e.event_id
            WHERE r.registration_id = %s
            FOR UPDATE OF r
        """, (registration_id,))

        registration = cursor.fetchone()

        if not registration:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Registration not found."
            }), 404

        approval_status = registration[1]
        organizer_id = registration[2]

        if (
            current_user["role"] != "Admin"
            and organizer_id != current_user["user_id"]
        ):
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "You are not authorized to mark this attendance."
            }), 403

        if approval_status != "Approved":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Attendance can only be marked for Approved registrations."
            }), 400

        cursor.execute("""
            UPDATE public.registrations
            SET attendance_status = %s
            WHERE registration_id = %s
            RETURNING registration_id, attendance_status
        """, (attendance_status, registration_id))

        updated = cursor.fetchone()

        if attendance_status == "Absent":
            cursor.execute("""
                UPDATE public.certificates
                SET certificate_status = 'Under Review'
                WHERE registration_id = %s
                  AND certificate_status = 'Active'
            """, (registration_id,))

        conn.commit()

        return jsonify({
            "success": True,
            "message": "Attendance marked successfully.",
            "registration": {
                "registration_id": updated[0],
                "attendance_status": updated[1]
            }
        }), 200

    except psycopg2.Error as e:
        conn.rollback()
        print("Attendance API Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to mark attendance."
        }), 500

    finally:
        conn.close()


# =====================================================
# ORGANIZER / ADMIN: EXPORT EVENT REGISTRATIONS TO EXCEL
# =====================================================

@registrations_bp.route(
    "/events/<int:event_id>/export",
    methods=["GET"]
)
@role_required("Organizer", "Admin")
def export_event_registrations(event_id):

    conn = get_connection()

    if conn is None:
        return jsonify({
            "success": False,
            "message": "Database connection failed."
        }), 500

    try:
        cursor = conn.cursor()
        current_user = g.current_user

        # -------------------------------------------------
        # FETCH EVENT AND CHECK OWNERSHIP
        # -------------------------------------------------

        cursor.execute("""
            SELECT
                event_id,
                event_title,
                venue,
                start_at,
                end_at,
                organizer_id,
                is_paid,
                registration_fee
            FROM public.events
            WHERE event_id = %s
        """, (event_id,))

        event = cursor.fetchone()

        if not event:
            return jsonify({
                "success": False,
                "message": "Event not found."
            }), 404

        # Organizers can export only their own events.
        # Admins can export any event.
        if (
            current_user["role"] != "Admin"
            and event[5] != current_user["user_id"]
        ):
            return jsonify({
                "success": False,
                "message": "You are not authorized to export registrations for this event."
            }), 403

        # -------------------------------------------------
        # FETCH ALL REGISTRATION AND STUDENT DETAILS
        # -------------------------------------------------

        cursor.execute("""
            SELECT
                r.registration_id,
                u.full_name,
                u.email,
                u.prn,
                u.department,
                u.phone,
                r.registration_date,
                r.payment_amount,
                r.payment_status,
                r.payment_method,
                r.payment_received_at,
                r.approval_status,
                r.attendance_status
            FROM public.registrations r
            JOIN public.users u
                ON r.student_id = u.user_id
            WHERE r.event_id = %s
            ORDER BY r.registration_date DESC
        """, (event_id,))

        registrations = cursor.fetchall()

        # -------------------------------------------------
        # CREATE EXCEL WORKBOOK
        # -------------------------------------------------

        workbook = Workbook()
        worksheet = workbook.active
        worksheet.title = "Registrations"

        # Theme colors.
        purple_fill = PatternFill(
            fill_type="solid",
            fgColor="7652D6"
        )

        light_purple_fill = PatternFill(
            fill_type="solid",
            fgColor="F0EDFA"
        )

        dark_fill = PatternFill(
            fill_type="solid",
            fgColor="31215C"
        )

        white_font = Font(
            name="Arial",
            bold=True,
            color="FFFFFF",
            size=11
        )

        title_font = Font(
            name="Arial",
            bold=True,
            color="FFFFFF",
            size=16
        )

        section_font = Font(
            name="Arial",
            bold=True,
            color="7652D6",
            size=11
        )

        normal_font = Font(
            name="Arial",
            size=10,
            color="333333"
        )

        thin_border = Border(
            bottom=Side(
                style="thin",
                color="E2DDF0"
            )
        )

        # -------------------------------------------------
        # EVENT INFORMATION SECTION
        # -------------------------------------------------

        worksheet.merge_cells("A1:M1")
        worksheet["A1"] = "CAMPUSCONNECT - EVENT REGISTRATION REPORT"
        worksheet["A1"].fill = dark_fill
        worksheet["A1"].font = title_font
        worksheet["A1"].alignment = Alignment(
            horizontal="center",
            vertical="center"
        )
        worksheet.row_dimensions[1].height = 32

        worksheet.merge_cells("A2:M2")
        worksheet["A2"] = f"Event: {event[1]}"
        worksheet["A2"].font = Font(
            name="Arial",
            bold=True,
            size=12,
            color="31215C"
        )

        worksheet.merge_cells("A3:M3")
        worksheet["A3"] = f"Venue: {event[2] or 'Not specified'}"
        worksheet["A3"].font = normal_font

        worksheet.merge_cells("A4:M4")
        worksheet["A4"] = (
            f"Event Start: {event[3].strftime('%d-%m-%Y %I:%M %p') if event[3] else 'N/A'}"
            f"    |    Event End: {event[4].strftime('%d-%m-%Y %I:%M %p') if event[4] else 'N/A'}"
        )
        worksheet["A4"].font = normal_font

        worksheet.merge_cells("A5:M5")
        worksheet["A5"] = (
            f"Registration Type: {'Paid' if event[6] else 'Free'}"
            f"    |    Registration Fee: ₹{float(event[7] or 0):.2f}"
        )
        worksheet["A5"].font = normal_font

        worksheet.merge_cells("A6:M6")
        worksheet["A6"] = (
            f"Total Registrations: {len(registrations)}"
            f"    |    Report Generated: {datetime.now().strftime('%d-%m-%Y %I:%M %p')}"
        )
        worksheet["A6"].font = section_font

        # -------------------------------------------------
        # REGISTRATION TABLE HEADERS
        # -------------------------------------------------

        headers = [
            "Registration ID",
            "Student Name",
            "Email",
            "PRN",
            "Department",
            "Phone",
            "Registration Date",
            "Payment Amount (INR)",
            "Payment Status",
            "Payment Method",
            "Payment Received Date",
            "Approval Status",
            "Attendance Status"
        ]

        header_row = 8

        for col_num, header in enumerate(headers, start=1):
            cell = worksheet.cell(
                row=header_row,
                column=col_num,
                value=header
            )

            cell.fill = purple_fill
            cell.font = white_font
            cell.alignment = Alignment(
                horizontal="center",
                vertical="center",
                wrap_text=True
            )

        worksheet.row_dimensions[header_row].height = 35

        # -------------------------------------------------
        # ADD REGISTRATION DATA
        # -------------------------------------------------

        for row_num, registration in enumerate(
            registrations,
            start=header_row + 1
        ):

            values = [
                registration[0],
                registration[1],
                registration[2],
                registration[3],
                registration[4],
                registration[5],
                registration[6],
                (
                    float(registration[7])
                    if registration[7] is not None
                    else None
                ),
                registration[8],
                registration[9],
                registration[10],
                registration[11],
                registration[12]
            ]

            for col_num, value in enumerate(values, start=1):

                if isinstance(value, datetime):
                    value = value.replace(tzinfo=None)

                cell = worksheet.cell(
                    row=row_num,
                    column=col_num,
                    value=value
                )

                cell.font = normal_font
                cell.border = thin_border
                cell.alignment = Alignment(
                    vertical="center",
                    wrap_text=True
                )

                # Alternate row background.
                if row_num % 2 == 0:
                    cell.fill = light_purple_fill

                # Date formatting.
                if col_num in (7, 11) and value is not None:
                    cell.number_format = "DD-MM-YYYY HH:MM AM/PM"

                # Currency formatting.
                if col_num == 8 and value is not None:
                    cell.number_format = '"₹"#,##0.00'

        # -------------------------------------------------
        # EXCEL TABLE AND FILTERS
        # -------------------------------------------------

        last_row = header_row + len(registrations)

        if registrations:
            table = Table(
                displayName="EventRegistrations",
                ref=f"A{header_row}:M{last_row}"
            )

            table_style = TableStyleInfo(
                name="TableStyleMedium4",
                showFirstColumn=False,
                showLastColumn=False,
                showRowStripes=True,
                showColumnStripes=False
            )

            table.tableStyleInfo = table_style
            worksheet.add_table(table)
        else:
            worksheet.auto_filter.ref = f"A{header_row}:M{header_row}"

        # -------------------------------------------------
        # COLUMN WIDTHS
        # -------------------------------------------------

        column_widths = {
            "A": 16,
            "B": 24,
            "C": 32,
            "D": 18,
            "E": 20,
            "F": 17,
            "G": 23,
            "H": 21,
            "I": 18,
            "J": 20,
            "K": 25,
            "L": 19,
            "M": 19
        }

        for column, width in column_widths.items():
            worksheet.column_dimensions[column].width = width

        # Freeze the header and keep event information visible.
        worksheet.freeze_panes = "A9"

        # Set print orientation.
        worksheet.page_setup.orientation = "landscape"
        worksheet.page_setup.fitToWidth = 1
        worksheet.sheet_properties.pageSetUpPr.fitToPage = True

        # -------------------------------------------------
        # CREATE EXCEL FILE IN MEMORY
        # -------------------------------------------------

        excel_file = BytesIO()
        workbook.save(excel_file)
        excel_file.seek(0)

        # Create a safe filename.
        safe_title = "".join(
            char if char.isalnum() or char in (" ", "-", "_") else ""
            for char in event[1]
        ).strip()

        safe_title = "_".join(safe_title.split())

        if not safe_title:
            safe_title = f"Event_{event_id}"

        filename = f"{safe_title}_Registrations.xlsx"

        return send_file(
            excel_file,
            as_attachment=True,
            download_name=filename,
            mimetype=(
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            )
        )

    except psycopg2.Error as e:
        print("Export Event Registrations Database Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to retrieve registration data for export."
        }), 500

    except Exception as e:
        print("Export Event Registrations Error:", e)

        return jsonify({
            "success": False,
            "message": "Unable to generate the Excel report."
        }), 500

    finally:
        conn.close()
