from fastapi.testclient import TestClient

from main import app


client = TestClient(app)


def test_index_serves_static_page():
    response = client.get("/")

    assert response.status_code == 200
    assert "Project Management MVP" in response.text


def test_hello_api():
    response = client.get("/api/hello")

    assert response.status_code == 200
    assert response.json() == {"message": "Hello from FastAPI"}
