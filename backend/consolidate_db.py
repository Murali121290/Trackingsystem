import json
from app.database import engine
from sqlalchemy import text

def run_consolidation():
    with engine.connect() as conn:
        print("1. Adding JSONB columns to feedback_tickets...")
        conn.execute(text("""
            ALTER TABLE feedback_tickets 
            ADD COLUMN IF NOT EXISTS messages JSONB DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS comments JSONB DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS assignments JSONB DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS status_history JSONB DEFAULT '[]'::jsonb,
            ADD COLUMN IF NOT EXISTS assigned_to_name VARCHAR(255),
            ADD COLUMN IF NOT EXISTS assigned_by_name VARCHAR(255);
        """))
        conn.commit()

        # Check if feedback_messages exists
        check_msg = conn.execute(text("SELECT to_regclass('public.feedback_messages')")).scalar()
        if check_msg:
            print("2. Migrating existing messages...")
            conn.execute(text("""
                UPDATE feedback_tickets t
                SET messages = COALESCE((
                    SELECT jsonb_agg(
                        jsonb_build_object(
                            'id', m.id,
                            'direction', m.direction,
                            'sender_email', m.sender_email,
                            'recipient_email', m.recipient_email,
                            'subject', m.subject,
                            'body_text', m.body_text,
                            'body_html', m.body_html,
                            'sent_at', to_char(m.sent_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF'),
                            'is_internal_note', m.is_internal_note
                        ) ORDER BY m.sent_at ASC
                    )
                    FROM feedback_messages m
                    WHERE m.ticket_id = t.id
                ), '[]'::jsonb);
            """))
            conn.commit()

        # Check if feedback_assignments exists
        check_asgn = conn.execute(text("SELECT to_regclass('public.feedback_assignments')")).scalar()
        if check_asgn:
            print("3. Migrating existing assignments...")
            conn.execute(text("""
                UPDATE feedback_tickets t
                SET assignments = COALESCE((
                    SELECT jsonb_agg(
                        jsonb_build_object(
                            'id', a.id,
                            'developer_id', a.assigned_to_id,
                            'developer_name', u.first_name || ' ' || COALESCE(u.last_name, ''),
                            'assigned_at', to_char(a.assigned_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF'),
                            'notes', a.notes,
                            'is_active', a.is_active
                        ) ORDER BY a.assigned_at DESC
                    )
                    FROM feedback_assignments a
                    LEFT JOIN users u ON u.id = a.assigned_to_id
                    WHERE a.ticket_id = t.id
                ), '[]'::jsonb);
            """))
            conn.commit()

        # Check if feedback_status_history exists
        check_hist = conn.execute(text("SELECT to_regclass('public.feedback_status_history')")).scalar()
        if check_hist:
            print("4. Migrating existing status history...")
            conn.execute(text("""
                UPDATE feedback_tickets t
                SET status_history = COALESCE((
                    SELECT jsonb_agg(
                        jsonb_build_object(
                            'id', h.id,
                            'from_status', h.from_status,
                            'to_status', h.to_status,
                            'changed_at', to_char(h.changed_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF'),
                            'note', h.note
                        ) ORDER BY h.changed_at DESC
                    )
                    FROM feedback_status_history h
                    WHERE h.ticket_id = t.id
                ), '[]'::jsonb);
            """))
            conn.commit()

        # Update assigned_to_name from users table
        conn.execute(text("""
            UPDATE feedback_tickets t
            SET assigned_to_name = TRIM(u.first_name || ' ' || COALESCE(u.last_name, ''))
            FROM users u
            WHERE t.assigned_to_id = u.id AND t.assigned_to_name IS NULL;
        """))
        conn.commit()

        # 5. Drop the 6 remaining tables
        print("5. Dropping the 6 remaining tables...")
        conn.execute(text("""
            DROP TABLE IF EXISTS feedback_messages CASCADE;
            DROP TABLE IF EXISTS feedback_assignments CASCADE;
            DROP TABLE IF EXISTS feedback_attachments CASCADE;
            DROP TABLE IF EXISTS feedback_internal_comments CASCADE;
            DROP TABLE IF EXISTS feedback_status_history CASCADE;
            DROP TABLE IF EXISTS email_processing_logs CASCADE;
        """))
        conn.commit()

        # Verify what tables remain
        res = conn.execute(text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name LIKE 'feedback_%'
        """)).fetchall()
        print("CRM tables remaining in public schema:", [r[0] for r in res])

if __name__ == "__main__":
    run_consolidation()
