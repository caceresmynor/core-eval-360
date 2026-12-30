ALTER TABLE users ADD COLUMN is_superadmin integer NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN whatsapp_only integer NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN department text;

ALTER TABLE users ADD COLUMN position text;

ALTER TABLE users ADD COLUMN employee_code text;

ALTER TABLE users ADD COLUMN gender text;

ALTER TABLE users ADD COLUMN hire_date text;

ALTER TABLE sessions ADD COLUMN active_tenant_id text REFERENCES tenants(id) ON DELETE SET NULL;

ALTER TABLE projects ADD COLUMN benchmark_group text;

CREATE INDEX projects_benchmark_group_idx ON projects (benchmark_group);

CREATE INDEX users_tenant_department_idx ON users (tenant_id, department);
