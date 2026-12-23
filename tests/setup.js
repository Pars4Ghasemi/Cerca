// Integration tests use a dedicated database so they never touch demo data.
process.env.MONGO_URL ||= 'mongodb://localhost:27017'
process.env.DB_NAME = 'cerca_test'
delete process.env.ANTHROPIC_API_KEY // always exercise the offline fallback
