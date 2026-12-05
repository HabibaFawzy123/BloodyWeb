# Bloody Web (Flask + SQLite)

## Run (PowerShell)
    pip install -r requirements.txt
    flask --app app init-db          # creates blood_bank.db from schema.sql
    flask --app app create-admin     # optional: creates a System_Admin user
    python app.py                    # open http://127.0.0.1:5000

## Structure
    app.py            Flask backend (pages + API)
    schema.sql        SQLite schema (added a phone column to Banks and Hospitals)
    templates/        index.html (login/register/forgot), dashboard.html
    static/           css/, js/, images/

## Notes
- Email is stored as `username` in the Users table.
- "Forgot password" is still front-end only (no email is sent).
