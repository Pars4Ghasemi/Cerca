// Integration tests use a dedicated database so they never touch demo data.
process.env.MONGO_URL ||= 'mongodb://localhost:27017'
process.env.DB_NAME = 'cerca_test'
delete process.env.ANTHROPIC_API_KEY // always exercise the offline fallback
// Tests create many sandboxes from one fake client; the cap itself is tested explicitly.
process.env.MAX_SANDBOXES = '100000'
process.env.MAX_SANDBOXES_PER_IP = '100000'
