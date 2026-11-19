from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager
from sqlalchemy.engine import URL

app = Flask(__name__)
app.secret_key = "hotel_management_secret_key"

connection_url = URL.create(
    "mysql+pymysql",
    username="root",
    password="ngoc2805",   
    host="localhost",
    port=3306,
    database="quan_ly_khach_san",
    query={"charset": "utf8mb4"}
)

app.config["SQLALCHEMY_DATABASE_URI"] = connection_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db = SQLAlchemy(app=app)
login = LoginManager(app=app)