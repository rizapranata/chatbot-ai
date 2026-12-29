ALTER TABLE "classes" ADD COLUMN "membership_locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- One short membership mutex covers legacy writers as well as the Admin API.
CREATE FUNCTION flubot_membership_mutex() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(872111);
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE FUNCTION flubot_membership_locked(target uuid) RETURNS boolean LANGUAGE sql VOLATILE AS $$
 SELECT COALESCE((SELECT c.membership_locked OR
  EXISTS(SELECT 1 FROM assessment_configs WHERE run_id=c.research_run_id AND opens_at<=clock_timestamp()) OR
  EXISTS(SELECT 1 FROM learning_configs WHERE run_id=c.research_run_id AND opens_at<=clock_timestamp()) OR
  EXISTS(SELECT 1 FROM posttest_releases WHERE class_id=c.id AND opens_at<=clock_timestamp()) OR
  EXISTS(SELECT 1 FROM enrollments e WHERE e.class_id=c.id AND (
   EXISTS(SELECT 1 FROM assessment_attempts WHERE enrollment_id=e.id) OR
   EXISTS(SELECT 1 FROM learning_sessions WHERE enrollment_id=e.id) OR
   EXISTS(SELECT 1 FROM participation_sessions WHERE enrollment_id=e.id)))
 FROM classes c WHERE c.id=target),true)
$$;
--> statement-breakpoint
CREATE FUNCTION flubot_guard_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.account_id,NEW.class_id,NEW.research_run_id,NEW.study_group,NEW.is_fixture)
   IS NOT DISTINCT FROM (OLD.account_id,OLD.class_id,OLD.research_run_id,OLD.study_group,OLD.is_fixture) THEN RETURN NEW; END IF;
 IF TG_OP<>'INSERT' THEN
  IF flubot_membership_locked(OLD.class_id) THEN
   RAISE EXCEPTION 'Membership locked' USING ERRCODE='55000',CONSTRAINT='class_membership_locked';
  END IF;
 END IF;
 IF TG_OP<>'DELETE' THEN
  IF flubot_membership_locked(NEW.class_id) THEN
   RAISE EXCEPTION 'Membership locked' USING ERRCODE='55000',CONSTRAINT='class_membership_locked';
  END IF;
  RETURN NEW;
 END IF;
 RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER membership_mutex BEFORE INSERT OR UPDATE OR DELETE ON enrollments FOR EACH STATEMENT EXECUTE FUNCTION flubot_membership_mutex();
--> statement-breakpoint
CREATE TRIGGER membership_guard BEFORE INSERT OR UPDATE OR DELETE ON enrollments FOR EACH ROW EXECUTE FUNCTION flubot_guard_membership();
--> statement-breakpoint
CREATE FUNCTION flubot_latch_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME IN ('assessment_attempts','learning_sessions','participation_sessions') THEN
  UPDATE classes SET membership_locked=true WHERE id=(SELECT class_id FROM enrollments WHERE id=NEW.enrollment_id) AND NOT membership_locked;
 ELSE
  -- Latch the old schedule before it can be deleted or moved into the future.
  IF TG_OP<>'INSERT' THEN
   IF OLD.opens_at<=clock_timestamp() THEN
    IF TG_TABLE_NAME='posttest_releases' THEN
     UPDATE classes SET membership_locked=true WHERE id=OLD.class_id AND NOT membership_locked;
    ELSE
     UPDATE classes SET membership_locked=true WHERE research_run_id=OLD.run_id AND NOT membership_locked;
    END IF;
   END IF;
  END IF;
  IF TG_OP<>'DELETE' THEN
   IF NEW.opens_at<=clock_timestamp() THEN
    IF TG_TABLE_NAME='posttest_releases' THEN
     UPDATE classes SET membership_locked=true WHERE id=NEW.class_id AND NOT membership_locked;
    ELSE
     UPDATE classes SET membership_locked=true WHERE research_run_id=NEW.run_id AND NOT membership_locked;
    END IF;
   END IF;
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['assessment_configs','learning_configs','posttest_releases'] LOOP
  EXECUTE format('CREATE TRIGGER membership_mutex BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH STATEMENT EXECUTE FUNCTION flubot_membership_mutex()',t);
  EXECUTE format('CREATE TRIGGER membership_latch BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION flubot_latch_membership()',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['assessment_attempts','learning_sessions','participation_sessions'] LOOP
  EXECUTE format('CREATE TRIGGER membership_mutex BEFORE INSERT ON %I FOR EACH STATEMENT EXECUTE FUNCTION flubot_membership_mutex()',t);
  EXECUTE format('CREATE TRIGGER membership_latch BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION flubot_latch_membership()',t);
 END LOOP;
END $$;
--> statement-breakpoint
UPDATE classes SET membership_locked=true WHERE flubot_membership_locked(id);
--> statement-breakpoint
CREATE FUNCTION flubot_preserve_membership_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (OLD.membership_locked AND NOT NEW.membership_locked) OR
  ((OLD.research_run_id,OLD.teacher_account_id,OLD.is_fixture) IS DISTINCT FROM (NEW.research_run_id,NEW.teacher_account_id,NEW.is_fixture)
   AND flubot_membership_locked(OLD.id)) THEN
  RAISE EXCEPTION 'Membership locked' USING ERRCODE='55000',CONSTRAINT='class_membership_locked';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER membership_lock_preserved BEFORE UPDATE ON classes FOR EACH ROW EXECUTE FUNCTION flubot_preserve_membership_lock();
