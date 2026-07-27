-- PostgreSQL Function & Trigger for Document Event Notifications

CREATE OR REPLACE FUNCTION notify_document_change()
RETURNS trigger AS $$
DECLARE
    payload json;
    doc_id bigint;
BEGIN
    -- Avoid notifying on UPDATE if no values were changed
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
