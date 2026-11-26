\getenv migrator_password DB_MIGRATOR_PASSWORD
\getenv app_password DB_APP_PASSWORD

BEGIN;

CREATE ROLE blindschool_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE blindschool_app LOGIN PASSWORD :'app_password';
ALTER DATABASE blindschool OWNER TO blindschool_migrator;

REVOKE ALL ON DATABASE blindschool FROM PUBLIC;
GRANT CONNECT ON DATABASE blindschool TO blindschool_app;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO blindschool_app;

ALTER DEFAULT PRIVILEGES FOR ROLE blindschool_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO blindschool_app;
ALTER DEFAULT PRIVILEGES FOR ROLE blindschool_migrator IN SCHEMA public
  GRANT USAGE ON SEQUENCES TO blindschool_app;

COMMIT;
