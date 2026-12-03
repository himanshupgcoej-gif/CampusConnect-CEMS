
from flask import Blueprint, request, jsonify, g
from database import get_connection
from routes.auth import role_required
from email_service import (
    send_registration_confirmation,
    send_registration_approved
)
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

        # Lock event row while checking available seats.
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

        # Event must be published.
        if event_status != "Published":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "This event is not open for registration."
            }), 400

        # Prevent registration after the event has started.
        cursor.execute("""
            SELECT NOW() >= %s
        """, (event_start,))

        if cursor.fetchone()[0]:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Registration is closed because this event has already started."
            }), 400

        # Check registration deadline.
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

        # Fetch student details for email notification.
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

        # Check whether this student already registered.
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

        # Check available capacity.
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

        # Set payment details according to event type.
        if is_paid:
            payment_status = "Pending"
            payment_amount = registration_fee
        else:
            payment_status = "Not Required"
            payment_amount = None

        # Create registration.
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

        # Commit registration before sending email.
        conn.commit()

        # Send registration confirmation email.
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

        # Admin can view all events.
        # Organizer can view only their own events.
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

        # Check event ownership.
        if (
            current_user["role"] != "Admin"
            and organizer_id != current_user["user_id"]
        ):
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "You are not authorized to verify this payment."
            }), 403

        # Payment verification is only for paid events.
        if not is_paid:
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Payment verification is not required for free events."
            }), 400

        # Do not modify payment after registration is approved.
        if approval_status == "Approved":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Payment cannot be changed after registration approval."
            }), 400

        # Do not allow changing a payment already marked Received.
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

        # Fetch registration, student and event details.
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

        # Check event ownership.
        if (
            current_user["role"] != "Admin"
            and organizer_id != current_user["user_id"]
        ):
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "You are not authorized to manage this registration."
            }), 403

        # Only Pending registrations can be updated.
        if current_status != "Pending":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Only Pending registrations can be updated."
            }), 400

        # Paid registrations require verified payment before approval.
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

        # Update registration status.
        cursor.execute("""
            UPDATE public.registrations
            SET approval_status = %s
            WHERE registration_id = %s
            RETURNING registration_id, approval_status
        """, (new_status, registration_id))

        updated = cursor.fetchone()
        conn.commit()

        email_sent = None

        # Send approval email only when approved.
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

        # Check event ownership.
        if (
            current_user["role"] != "Admin"
            and organizer_id != current_user["user_id"]
        ):
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "You are not authorized to mark this attendance."
            }), 403

        # Attendance is allowed only for approved students.
        if approval_status != "Approved":
            conn.rollback()
            return jsonify({
                "success": False,
                "message": "Attendance can only be marked for Approved registrations."
            }), 400

        # Update attendance.
        cursor.execute("""
            UPDATE public.registrations
            SET attendance_status = %s
            WHERE registration_id = %s
            RETURNING registration_id, attendance_status
        """, (attendance_status, registration_id))

        updated = cursor.fetchone()

        # If marked Absent, flag any existing Active certificate.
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
