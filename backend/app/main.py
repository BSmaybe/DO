from __future__ import annotations

from datetime import date, time
from pathlib import Path
import shutil
import uuid
from typing import Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import schemas
from .storage import Storage

app = FastAPI(title="Desk Booking API", version="0.1.0")
store = Storage()
UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/static", StaticFiles(directory=UPLOAD_DIR), name="static")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_admin(x_role: Optional[str] = Header(default=None)) -> None:
    if x_role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role required",
        )


@app.get("/health", response_model=schemas.Message)
async def health() -> schemas.Message:
    return schemas.Message(message="ok")


@app.get("/offices", response_model=list[schemas.Office])
async def list_offices() -> list[schemas.Office]:
    return store.list_offices()


@app.post(
    "/offices",
    response_model=schemas.Office,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
async def create_office(payload: schemas.OfficeCreate) -> schemas.Office:
    return store.create_office(payload)


@app.patch(
    "/offices/{office_id}",
    response_model=schemas.Office,
    dependencies=[Depends(require_admin)],
)
async def update_office(office_id: int, payload: schemas.OfficeUpdate) -> schemas.Office:
    try:
        return store.update_office(office_id, payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Office not found")


@app.delete(
    "/offices/{office_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
)
async def delete_office(office_id: int) -> None:
    try:
        store.delete_office(office_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Office not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return None


@app.get("/floors", response_model=list[schemas.Floor])
async def list_floors(office_id: Optional[int] = Query(default=None)) -> list[schemas.Floor]:
    return store.list_floors(office_id)


@app.post(
    "/floors",
    response_model=schemas.Floor,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
async def create_floor(payload: schemas.FloorCreate) -> schemas.Floor:
    try:
        return store.create_floor(payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Office not found")


@app.patch(
    "/floors/{floor_id}",
    response_model=schemas.Floor,
    dependencies=[Depends(require_admin)],
)
async def update_floor(floor_id: int, payload: schemas.FloorUpdate) -> schemas.Floor:
    try:
        return store.update_floor(floor_id, payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Floor not found")


@app.delete(
    "/floors/{floor_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
)
async def delete_floor(floor_id: int) -> None:
    try:
        store.delete_floor(floor_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Floor not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return None


@app.post(
    "/floors/{floor_id}/plan",
    response_model=schemas.Floor,
    dependencies=[Depends(require_admin)],
)
async def upload_floor_plan(
    floor_id: int,
    request: Request,
    file: UploadFile = File(...),
) -> schemas.Floor:
    if file.content_type not in {"image/png", "image/x-png"}:
        raise HTTPException(status_code=400, detail="Only PNG files are supported")
    extension = Path(file.filename or "").suffix.lower()
    if extension and extension != ".png":
        raise HTTPException(status_code=400, detail="Only PNG files are supported")
    filename = f"floor_{floor_id}_{uuid.uuid4().hex}.png"
    destination = UPLOAD_DIR / filename
    with destination.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    plan_url = f"{request.base_url}static/{filename}"
    try:
        return store.update_floor(floor_id, schemas.FloorUpdate(plan_url=plan_url))
    except KeyError:
        raise HTTPException(status_code=404, detail="Floor not found")


@app.get("/desks", response_model=list[schemas.Desk])
async def list_desks(floor_id: Optional[int] = Query(default=None)) -> list[schemas.Desk]:
    return store.list_desks(floor_id)


@app.post(
    "/desks",
    response_model=schemas.Desk,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
async def create_desk(payload: schemas.DeskCreate) -> schemas.Desk:
    try:
        return store.create_desk(payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Floor not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.patch(
    "/desks/{desk_id}",
    response_model=schemas.Desk,
    dependencies=[Depends(require_admin)],
)
async def update_desk(desk_id: int, payload: schemas.DeskUpdate) -> schemas.Desk:
    try:
        return store.update_desk(desk_id, payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Desk not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.delete(
    "/desks/{desk_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
)
async def delete_desk(desk_id: int) -> None:
    try:
        store.delete_desk(desk_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Desk not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return None


@app.get("/availability", response_model=schemas.AvailabilityResponse)
async def check_availability(
    desk_id: int = Query(..., gt=0),
    reservation_date: date = Query(...),
    start_time: time = Query(...),
    end_time: time = Query(...),
    user_id: Optional[str] = Query(default=None),
) -> schemas.AvailabilityResponse:
    if start_time >= end_time:
        raise HTTPException(status_code=400, detail="Start time must be before end time")
    try:
        return store.check_availability(desk_id, reservation_date, start_time, end_time, user_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Desk not found")


@app.get("/reservations", response_model=list[schemas.Reservation])
async def list_reservations(
    desk_id: Optional[int] = Query(default=None),
    reservation_date: Optional[date] = Query(default=None),
) -> list[schemas.Reservation]:
    return store.list_reservations(desk_id, reservation_date)


@app.post("/reservations", response_model=schemas.Reservation, status_code=status.HTTP_201_CREATED)
async def create_reservation(payload: schemas.ReservationCreate) -> schemas.Reservation:
    if payload.start_time >= payload.end_time:
        raise HTTPException(status_code=400, detail="Start time must be before end time")
    try:
        return store.create_reservation(payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Desk not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.post("/reservations/{reservation_id}/cancel", response_model=schemas.Reservation)
async def cancel_reservation(reservation_id: int) -> schemas.Reservation:
    try:
        return store.cancel_reservation(reservation_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Reservation not found")


@app.get("/policies", response_model=list[schemas.Policy])
async def list_policies(office_id: Optional[int] = Query(default=None)) -> list[schemas.Policy]:
    return store.list_policies(office_id)


@app.post(
    "/policies",
    response_model=schemas.Policy,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_admin)],
)
async def create_policy(payload: schemas.PolicyCreate) -> schemas.Policy:
    try:
        return store.create_policy(payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Office not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.patch(
    "/policies/{policy_id}",
    response_model=schemas.Policy,
    dependencies=[Depends(require_admin)],
)
async def update_policy(policy_id: int, payload: schemas.PolicyUpdate) -> schemas.Policy:
    try:
        return store.update_policy(policy_id, payload)
    except KeyError as exc:
        if exc.args and exc.args[0] == "office":
            raise HTTPException(status_code=404, detail="Office not found")
        raise HTTPException(status_code=404, detail="Policy not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.delete(
    "/policies/{policy_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
)
async def delete_policy(policy_id: int) -> None:
    try:
        store.delete_policy(policy_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Policy not found")
    return None
