
import { Pool } from "pg";

const pool = new Pool({
  connectionString: "postgresql://neondb_owner:npg_pva5Tjnhur6F@ep-round-recipe-a4mpy9w8-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require",   // your Neon connection string
  ssl: {
    rejectUnauthorized: false
  }
});

const schemaSQL = `
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE event_types (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    title VARCHAR(100) NOT NULL,
    description TEXT,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    buffer_minutes INTEGER DEFAULT 0 CHECK (buffer_minutes >= 0),
    slug VARCHAR(100) UNIQUE NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_event_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE availability_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    is_enabled BOOLEAN DEFAULT TRUE,
    CONSTRAINT fk_availability_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT unique_user_day UNIQUE (user_id, day_of_week)
);

CREATE TABLE availability_time_slots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    availability_rule_id UUID NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    CONSTRAINT fk_availability_rule
        FOREIGN KEY (availability_rule_id) REFERENCES availability_rules(id) ON DELETE CASCADE,
    CONSTRAINT valid_time_range CHECK (start_time < end_time)
);

CREATE TABLE bookings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_type_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    start_datetime TIMESTAMP NOT NULL,
    end_datetime TIMESTAMP NOT NULL,
    timezone VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'confirmed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_booking_event
        FOREIGN KEY (event_type_id) REFERENCES event_types(id) ON DELETE CASCADE,
    CONSTRAINT valid_booking_time CHECK (start_datetime < end_datetime)
);

CREATE INDEX idx_bookings_event_time
ON bookings (event_type_id, start_datetime, end_datetime);

ALTER TABLE bookings
ADD CONSTRAINT no_time_overlap
EXCLUDE USING gist (
    event_type_id WITH =,
    tsrange(start_datetime, end_datetime) WITH &&
)
WHERE (status = 'confirmed');

CREATE TABLE availability_overrides (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL,
    override_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    is_blocked BOOLEAN DEFAULT FALSE,
    CONSTRAINT fk_override_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

INSERT INTO users (name, email, timezone)
VALUES ('Default Admin', 'admin@example.com', 'Asia/Kolkata');

INSERT INTO event_types (
    user_id, title, description, duration_minutes, buffer_minutes, slug
)
SELECT id, '30 Min Meeting', 'Introductory call', 30, 5, '30-min-meeting'
FROM users
LIMIT 1;
`;

async function setupDatabase() {
  try {
    const client = await pool.connect();
    await client.query(schemaSQL);
    client.release();
    console.log("Database schema created successfully");
    process.exit(0);
  } catch (err) {
    console.error("Database setup failed:", err);
    process.exit(1);
  }
}

setupDatabase();
