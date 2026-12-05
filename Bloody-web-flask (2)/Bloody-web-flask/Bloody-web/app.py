import os
import sqlite3
from functools import wraps

from flask import (Flask, g, jsonify, redirect, render_template, request,
                   session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-secret-change-me")
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, "blood_bank.db")

# التاب في صفحة الدخول  ->  الـ role في الداتا بيز
TAB_TO_ROLE = {"hospital": "Hospital_Staff", "donation": "Bank_Staff"}


# ---------------------------------------------------------------
# 1) الداتا بيز
# ---------------------------------------------------------------
def get_db():
    """اتصال واحد لكل request."""
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")   # لازم في كل اتصال
    return g.db


@app.teardown_appcontext
def close_db(error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


@app.cli.command("init-db")
def init_db():
    """flask --app app init-db   -> بينشئ الجداول من schema.sql"""
    if os.path.exists(DATABASE):
        print("blood_bank.db already exists. Delete it first if you want a fresh one.")
        return
    db = sqlite3.connect(DATABASE)
    with open(os.path.join(BASE_DIR, "schema.sql"), encoding="utf-8") as f:
        db.executescript(f.read())
    db.close()
    print("Database created.")


@app.cli.command("create-admin")
def create_admin():
    """flask --app app create-admin   -> بيعمل يوزر System_Admin"""
    username = input("Admin username: ").strip().lower()
    password = input("Admin password: ")
    db = sqlite3.connect(DATABASE)
    db.execute(
        "INSERT INTO Users (username, password_hash, role) VALUES (?, ?, 'System_Admin')",
        (username, generate_password_hash(password)),
    )
    db.commit()
    db.close()
    print("Admin created.")


# ---------------------------------------------------------------
# 2) decorator الصلاحيات
# ---------------------------------------------------------------
def login_required(*roles):
    """@login_required()                 -> أي يوزر مسجل دخول
       @login_required("Bank_Staff")     -> موظف بنك بس"""
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            if "user_id" not in session:
                return jsonify(error="Please login first."), 401
            if roles and session["role"] not in roles:
                return jsonify(error="You are not allowed to do this."), 403
            return func(*args, **kwargs)
        return wrapper
    return decorator


# ---------------------------------------------------------------
# 3) الصفحات
# ---------------------------------------------------------------
@app.get("/")
def index():
    if "user_id" in session:
        return redirect(url_for("dashboard"))
    return render_template("index.html")


@app.get("/dashboard")
def dashboard():
    if "user_id" not in session:
        return redirect(url_for("index"))
    return render_template(
        "dashboard.html",
        org_name=session["org_name"],
        role=session["role"],
    )


# ---------------------------------------------------------------
# 4) التسجيل (Register) و الدخول (Login) و الخروج
# ---------------------------------------------------------------
@app.post("/register")
def register():
    d = request.get_json(silent=True) or {}
    account_type = d.get("account_type")
    name = (d.get("name") or "").strip()
    city = (d.get("city") or "").strip()
    email = (d.get("email") or "").strip().lower()
    phone = (d.get("phone") or "").strip()
    password = d.get("password") or ""

    if account_type not in TAB_TO_ROLE:
        return jsonify(error="Invalid account type."), 400
    if not name or not city or "@" not in email or len(password) < 6:
        return jsonify(error="Please fill in all the fields correctly."), 400

    db = get_db()
    try:
        # المؤسسة + اليوزر في transaction واحدة: يا الاتنين يتحفظوا يا ولا واحد
        if account_type == "hospital":
            cur = db.execute(
                "INSERT INTO Hospitals (hospital_name, city, phone) VALUES (?, ?, ?)",
                (name, city, phone),
            )
            bank_id, hospital_id = None, cur.lastrowid
        else:
            cur = db.execute(
                "INSERT INTO Banks (bank_name, city, phone) VALUES (?, ?, ?)",
                (name, city, phone),
            )
            bank_id, hospital_id = cur.lastrowid, None

        db.execute(
            """INSERT INTO Users (bank_id, hospital_id, username, password_hash, role)
               VALUES (?, ?, ?, ?, ?)""",
            (bank_id, hospital_id, email, generate_password_hash(password),
             TAB_TO_ROLE[account_type]),
        )
        db.commit()
    except sqlite3.IntegrityError:
        db.rollback()
        return jsonify(error="This email is already registered.", field="email"), 409

    return jsonify(message="Account created"), 201


@app.post("/login")
def login():
    d = request.get_json(silent=True) or {}
    username = (d.get("username") or "").strip().lower()
    password = d.get("password") or ""
    account_type = d.get("account_type")

    user = get_db().execute(
        "SELECT * FROM Users WHERE username = ?", (username,)
    ).fetchone()

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify(error="Wrong email or password."), 401

    # لازم التاب المختار يطابق نوع الحساب (الأدمن مسموح له من أي تاب)
    if user["role"] != "System_Admin" and TAB_TO_ROLE.get(account_type) != user["role"]:
        kind = "hospital" if user["role"] == "Hospital_Staff" else "donation center"
        return jsonify(error=f"This is a {kind} account. Choose the right tab."), 403

    db = get_db()
    if user["role"] == "Hospital_Staff":
        org = db.execute("SELECT hospital_name FROM Hospitals WHERE hospital_id = ?",
                         (user["hospital_id"],)).fetchone()[0]
    elif user["role"] == "Bank_Staff":
        org = db.execute("SELECT bank_name FROM Banks WHERE bank_id = ?",
                         (user["bank_id"],)).fetchone()[0]
    else:
        org = "System Admin"

    session.clear()
    session["user_id"] = user["user_id"]
    session["role"] = user["role"]
    session["bank_id"] = user["bank_id"]
    session["hospital_id"] = user["hospital_id"]
    session["org_name"] = org
    return jsonify(message="Logged in", role=user["role"])


@app.post("/logout")
def logout():
    session.clear()
    return jsonify(message="Logged out")


# ---------------------------------------------------------------
# 5) المخزون
# ---------------------------------------------------------------
def stock_rows(table, id_col, org_id=None):
    """بترجّع الـ 8 فصائل (حتى اللي كميتها 0). org_id=None -> مجموع كل الجهات."""
    if org_id is None:
        sql = f"""SELECT t.type_id, t.type_name, COALESCE(SUM(s.quantity), 0) AS quantity
                  FROM Blood_Types t LEFT JOIN {table} s ON s.type_id = t.type_id
                  GROUP BY t.type_id ORDER BY t.type_id"""
        rows = get_db().execute(sql)
    else:
        sql = f"""SELECT t.type_id, t.type_name, COALESCE(s.quantity, 0) AS quantity
                  FROM Blood_Types t
                  LEFT JOIN {table} s ON s.type_id = t.type_id AND s.{id_col} = ?
                  ORDER BY t.type_id"""
        rows = get_db().execute(sql, (org_id,))
    return [dict(r) for r in rows.fetchall()]


@app.get("/api/stock")
@login_required()
def api_stock():
    role = session["role"]
    if role == "Bank_Staff":
        sections = [{"title": "Your blood stock",
                     "items": stock_rows("bank_stock", "bank_id", session["bank_id"])}]
    elif role == "Hospital_Staff":
        sections = [{"title": "Your blood stock",
                     "items": stock_rows("Hospital_stock", "hospital_id", session["hospital_id"])}]
    else:
        sections = [
            {"title": "All donation centers (total)", "items": stock_rows("bank_stock", "bank_id")},
            {"title": "All hospitals (total)", "items": stock_rows("Hospital_stock", "hospital_id")},
        ]
    return jsonify(role=role, sections=sections)


def change_stock(db, table, id_col, org_id, type_id, change):
    """بتزوّد أو بتنقّص كمية فصيلة.
    مهم: SQLite بتفحص CHECK (quantity >= 0) على الصف الجديد *قبل* ON CONFLICT،
    فالـ upsert مع رقم سالب بيفشل دايمًا. عشان كده بنعمل UPDATE الأول،
    ولو الصف مش موجود بنعمل INSERT (للزيادة بس)."""
    cur = db.execute(
        f"UPDATE {table} SET quantity = quantity + ? WHERE {id_col} = ? AND type_id = ?",
        (change, org_id, type_id),
    )
    if cur.rowcount == 0:
        if change < 0:
            raise sqlite3.IntegrityError("no stock of this type")
        db.execute(
            f"INSERT INTO {table} ({id_col}, type_id, quantity) VALUES (?, ?, ?)",
            (org_id, type_id, change),
        )


def parse_int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


@app.post("/api/stock/update")
@login_required("Bank_Staff", "Hospital_Staff")
def api_stock_update():
    """body: {"type_id": 1, "change": 5}   (موجب يزوّد، سالب يقلّل)"""
    d = request.get_json(silent=True) or {}
    type_id, change = parse_int(d.get("type_id")), parse_int(d.get("change"))
    if type_id is None or not change:
        return jsonify(error="Choose a blood type and a non-zero amount."), 400

    if session["role"] == "Bank_Staff":
        table, id_col, org_id = "bank_stock", "bank_id", session["bank_id"]
    else:
        table, id_col, org_id = "Hospital_stock", "hospital_id", session["hospital_id"]

    db = get_db()
    try:
        change_stock(db, table, id_col, org_id, type_id, change)
        db.commit()
    except sqlite3.IntegrityError:
        db.rollback()
        return jsonify(error="Not enough stock (or invalid blood type)."), 400
    return jsonify(message="Stock updated")


@app.get("/api/hospitals")
@login_required("Bank_Staff")
def api_hospitals():
    rows = get_db().execute(
        "SELECT hospital_id, hospital_name, city FROM Hospitals ORDER BY hospital_name"
    ).fetchall()
    return jsonify([dict(r) for r in rows])


@app.post("/api/transfer")
@login_required("Bank_Staff")
def api_transfer():
    """بنك يبعت دم لمستشفى. body: {"hospital_id": 1, "type_id": 2, "quantity": 3}"""
    d = request.get_json(silent=True) or {}
    hospital_id = parse_int(d.get("hospital_id"))
    type_id = parse_int(d.get("type_id"))
    qty = parse_int(d.get("quantity"))
    if hospital_id is None or type_id is None or not qty or qty <= 0:
        return jsonify(error="Choose a hospital, a blood type and a positive quantity."), 400

    db = get_db()
    try:
        cur = db.execute(
            "UPDATE bank_stock SET quantity = quantity - ? WHERE bank_id = ? AND type_id = ?",
            (qty, session["bank_id"], type_id),
        )
        if cur.rowcount == 0:
            db.rollback()
            return jsonify(error="You have no stock of this blood type."), 400

        change_stock(db, "Hospital_stock", "hospital_id", hospital_id, type_id, qty)
        db.commit()     # الاتنين يتحفظوا مع بعض
    except sqlite3.IntegrityError:
        db.rollback()   # لو واحدة فشلت، الاتنين يتلغوا
        return jsonify(error="Not enough stock, or the hospital doesn't exist."), 400
    return jsonify(message="Blood sent to the hospital")


# ---------------------------------------------------------------
# 6) المتبرعين
# ---------------------------------------------------------------
@app.post("/api/donors")
@login_required("Bank_Staff")
def api_add_donor():
    d = request.get_json(silent=True) or {}
    name = (d.get("donor_name") or "").strip()
    if not name:
        return jsonify(error="Donor name is required."), 400
    db = get_db()
    db.execute("INSERT INTO Donors (donor_name, phone) VALUES (?, ?)",
               (name, (d.get("phone") or "").strip()))
    db.commit()
    return jsonify(message="Donor added"), 201


@app.get("/api/donors")
@login_required("Bank_Staff", "System_Admin")
def api_list_donors():
    rows = get_db().execute("SELECT * FROM Donors ORDER BY donor_id DESC").fetchall()
    return jsonify([dict(r) for r in rows])


if __name__ == "__main__":
    app.run(debug=True)
