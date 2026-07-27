"""add document events trigger

Revision ID: 001_add_document_events_trigger
Revises: 
Create Date: 2026-07-27

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "001_add_document_events_trigger"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("""
        CREATE OR REPLACE FUNCTION notify_document_change()
        RETURNS trigger AS $$
        DECLARE
            payload json;
            doc_id bigint;
        BEGIN
            IF (TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD) THEN
                RETURN NULL;
            END IF;

            IF (TG_OP = 'DELETE') THEN
                doc_id := OLD.id;
            ELSE
                doc_id := NEW.id;
            END IF;

            payload := json_build_object(
                'operation', TG_OP,
                'table', TG_TABLE_NAME,
                'id', doc_id
            );

            PERFORM pg_notify('document_events', payload::text);
            RETURN NULL;
        END;
        $$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS trigger_document_change ON documents;

        CREATE TRIGGER trigger_document_change
        AFTER INSERT OR UPDATE OR DELETE ON documents
        FOR EACH ROW
        EXECUTE FUNCTION notify_document_change();
    """)


def downgrade() -> None:
    op.execute("""
        DROP TRIGGER IF EXISTS trigger_document_change ON documents;
        DROP FUNCTION IF EXISTS notify_document_change();
    """)
