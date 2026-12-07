CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_date TEXT NOT NULL,
  booking_time TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 45,
  service TEXT NOT NULL,
  client_name TEXT NOT NULL,
  note TEXT DEFAULT '',
  source TEXT DEFAULT 'web',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(booking_date);