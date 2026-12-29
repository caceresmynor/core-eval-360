CREATE TABLE behaviors (
  id text PRIMARY KEY NOT NULL,
  tenant_id text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  competency_id text NOT NULL REFERENCES competencies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  sort_order integer DEFAULT 0 NOT NULL,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);

CREATE INDEX behaviors_tenant_competency_idx ON behaviors (tenant_id, competency_id, sort_order);

ALTER TABLE competencies ADD COLUMN project_id text REFERENCES projects(id) ON DELETE CASCADE;

DROP INDEX IF EXISTS competencies_tenant_name_uq;

CREATE UNIQUE INDEX competencies_tenant_project_name_uq ON competencies (tenant_id, project_id, name);

CREATE INDEX competencies_tenant_project_idx ON competencies (tenant_id, project_id, display_order);

ALTER TABLE questions ADD COLUMN behavior_id text REFERENCES behaviors(id) ON DELETE SET NULL;

ALTER TABLE questions ADD COLUMN target_score real;

ALTER TABLE projects ADD COLUMN scale_labels_json text;
