/* =========================================================
   SiNG BOX NORAEBANG
   BOOKING
========================================================= */

/* =====================
   SUPABASE
===================== */

const SUPABASE_URL = "https://tikatiahzawstvrdqfix.supabase.co";
const SUPABASE_KEY = "sb_publishable_ZfYe1fy7Dxu59HfTLSQ7Cw_EK0xGl34";

const supabaseClient = supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);


/* =========================================================
   BOOKING DATA
========================================================= */


let rooms = [];



async function loadRoomsFromSupabase() {

    const { data, error } = await supabaseClient
        .from("rooms")
        .select("id, name, capacity, image_path, display_order")
        .eq("is_active", true)
        .order("display_order", { ascending: true })
        .order("id", { ascending: true });

    if (error) {
        bookingDataFailed = true;
        console.error(
            "Could not load rooms:",
            error
        );
        return;
    }

    rooms = (data || []).map(room => ({
        id: room.id,
        title: room.name,
        guests: room.capacity,
        image: room.image_path || ""
    }));

    console.log(
        "Rooms loaded from Supabase:",
        rooms
    );
}


let pricingRules = [];


async function loadPricingRulesFromSupabase() {

    const { data, error } = await supabaseClient
        .from("pricing_rules")
        .select("*")
        .order("room_id", { ascending: true })
        .order("start_time", { ascending: true });


    if (error) {
        bookingDataFailed = true;

        console.error(
            "Could not load pricing rules:",
            error
        );

        return;
    }


    pricingRules = data;


    console.log(
        "Pricing rules loaded from Supabase:",
        pricingRules
    );
}


/* =========================================================
   TRANSLATIONS
========================================================= */

const translations = {

    fi: {

        "header.back":
            "Takaisin etusivulle",

        "intro.eyebrow":
            "VARAA KARAOKEHUONE",

        "intro.title":
            "Valitse<br>päivä.",

        "intro.text":
            "Valitse päivä nähdäksesi vapaat karaokehuoneet ja ajat.",


        "calendar.previous":
            "Edellinen kuukausi",

        "calendar.next":
            "Seuraava kuukausi",


        "legend.title":
            "SAATAVUUS",

        "legend.available":
            "Vapaa",

        "legend.selected":
            "Valittu",

        "legend.booked":
            "Varattu",

       
"legend.cleaning":
    "Siivousaika",


        "legend.help":
            "Valitse päivä nähdäksesi vapaat huoneet ja ajat.",


        "rooms.eyebrow":
            "VALITSE HUONE JA AIKA",

        "rooms.chooseRoom":
            "Valitse huone",

        "rooms.description":
            "Valitse aloitusaika ja varauksen kesto kokonaisina tunteina. Yksi huone varausta kohti. Varausten välissä on 15 minuutin siivousaika.",


        "footer.text":
            "Korealainen yksityishuonekaraoke Helsingissä.",


        "selectDate":
            "Valitse päivä",

        "availableTimes":
            "VAPAAT AJAT",

        "total":
            "Yhteensä",

        "upTo":
            "Enintään",

        "guests":
            "henkilöä",

        "from":
            "Alkaen",

        "hour":
            "h"
    },


    en: {

        "header.back":
            "Back to home",

        "intro.eyebrow":
            "BOOK A KARAOKE ROOM",

        "intro.title":
            "Choose<br>your date.",

        "intro.text":
            "Choose a date to see available karaoke rooms and times.",


        "calendar.previous":
            "Previous month",

        "calendar.next":
            "Next month",


        "legend.title":
            "AVAILABILITY",

        "legend.available":
            "Available",

        "legend.selected":
            "Selected",

        "legend.booked":
            "Booked",

       
"legend.cleaning":
    "Cleaning time",


        "legend.help":
            "Choose a date to see available rooms and times.",


        "rooms.eyebrow":
            "CHOOSE A ROOM AND TIME",

        "rooms.chooseRoom":
            "Choose a room",

        "rooms.description":
            "Choose a start time and duration in whole hours. One room per booking, with 15 minutes of cleaning time between bookings.",


        "footer.text":
            "Korean private-room karaoke in Helsinki.",


        "selectDate":
            "Select a date",

        "availableTimes":
            "AVAILABLE TIMES",

        "total":
            "Total",

        "upTo":
            "Up to",

        "guests":
            "guests",

        "from":
            "From",

        "hour":
            "hour"
    }

};



/* =========================================================
   LANGUAGE
========================================================= */

let currentLanguage = "fi";


function getTranslation(key) {

    return translations[currentLanguage][key] || key;

}


function getInitialLanguage() {

    try {

        const savedLanguage =
            localStorage.getItem(
                "singbox-language"
            );

        if (
            savedLanguage === "fi" ||
            savedLanguage === "en"
        ) {
            return savedLanguage;
        }

    } catch (error) {
        /* Continue */
    }


    const browserLanguage =
        (
            navigator.language ||
            ""
        ).toLowerCase();


    if (
        browserLanguage.startsWith("fi")
    ) {
        return "fi";
    }


    return "en";
}



function setLanguage(language) {

    if (!translations[language]) {
        return;
    }


    currentLanguage =
        language;


    document.documentElement.lang =
        language;


    document
        .querySelectorAll("[data-i18n]")
        .forEach(element => {

            const key =
                element.dataset.i18n;

            const value =
                translations[language][key];

            if (value !== undefined) {
                element.innerHTML = value;
            }

        });


    document
        .querySelectorAll("[data-i18n-aria]")
        .forEach(element => {

            const key =
                element.dataset.i18nAria;

            const value =
                translations[language][key];

            if (value !== undefined) {
                element.setAttribute(
                    "aria-label",
                    value
                );
            }

        });


    document
        .querySelectorAll(".lang-btn")
        .forEach(button => {

            const active =
                button.dataset.lang ===
                language;

            button.classList.toggle(
                "active",
                active
            );

            button.setAttribute(
                "aria-pressed",
                active
            );

        });


    updateWeekdays();


    try {

        localStorage.setItem(
            "singbox-language",
            language
        );

    } catch (error) {
        /* Site works without localStorage */
    }


    /*
        Redraw dynamic content in the
        newly selected language.
    */

    drawCalendar();
    drawRooms();

}



function updateWeekdays() {

    const weekdayTranslations = {

        fi: {
            mon: "Ma",
            tue: "Ti",
            wed: "Ke",
            thu: "To",
            fri: "Pe",
            sat: "La",
            sun: "Su"
        },

        en: {
            mon: "Mon",
            tue: "Tue",
            wed: "Wed",
            thu: "Thu",
            fri: "Fri",
            sat: "Sat",
            sun: "Sun"
        }

    };


    document
        .querySelectorAll("[data-weekday]")
        .forEach(element => {

            const day =
                element.dataset.weekday;

            element.textContent =
                weekdayTranslations[
                    currentLanguage
                ][day];

        });

}



/* =========================================================
   ELEMENTS
========================================================= */

const calendarDays =
    document.getElementById(
        "calendarDays"
    );

const monthTitle =
    document.getElementById(
        "monthTitle"
    );

const previousMonth =
    document.getElementById(
        "previousMonth"
    );

const nextMonth =
    document.getElementById(
        "nextMonth"
    );

const selectedDateTitle =
    document.getElementById(
        "selectedDateTitle"
    );

const roomsGrid =
    document.getElementById(
        "roomsGrid"
    );



/* =========================================================
   DATE
========================================================= */

function bookingDateKey(d) {
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}
function helsinkiClock() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).map(x=>[x.type,x.value]));
    return {date:new Date(+p.year,+p.month-1,+p.day), minutes: +p.hour*60 + +p.minute};
}
const today = helsinkiClock().date;
const lastBookingDate = new Date(today);
lastBookingDate.setDate(today.getDate()+365);
let bookingDataFailed = false;
let availability = [];
let availabilityState = "idle";
let availabilityRequest = 0;
let bookingSelection = null;
// Mobile room filter is independent of the selected booking time.
let mobileRoomId = null;
let lastRenderedSlotKey = null;
let checkoutStage = "select";
let paymentOutcome = "";
const includeTestBookings = new URLSearchParams(location.search).get("checkout") === "preview";



let displayedDate =
    new Date(
        today.getFullYear(),
        today.getMonth(),
        1
    );


let selectedDate =
    null;

/* =========================================================
   OPENING HOURS DATA
========================================================= */

let openingHoursData = [];
let openingExceptionsData = [];


async function loadOpeningCalendarData() {

    const {
        data: hours,
        error: hoursError
    } = await supabaseClient
        .from("opening_hours")
        .select(
            "weekday, opens_at, closes_at, closes_next_day, closed"
        );


    if (hoursError) {
        bookingDataFailed = true;

        console.error(
            "Could not load opening hours:",
            hoursError
        );

    } else {

        openingHoursData =
            hours || [];
    }


    const {
        data: exceptions,
        error: exceptionsError
    } = await supabaseClient
        .from("opening_exceptions")
        .select(
    "exception_date, exception_type, opens_at, closes_at, closes_next_day, blocks_booking, blocked_from, blocked_until, message_fi, message_en"
)
        .gte(
            "exception_date",
            bookingDateKey(today)
        );


    if (exceptionsError) {
        bookingDataFailed = true;

        console.error(
            "Could not load opening exceptions:",
            exceptionsError
        );

    } else {

        openingExceptionsData =
            exceptions || [];
    }
}

/* =========================================================
   DATE FORMATTERS
========================================================= */

function getLocale() {

    return currentLanguage === "fi"
        ? "fi-FI"
        : "en-US";

}


function getMonthTitle(
    year,
    month
) {

    const date =
        new Date(
            year,
            month,
            1
        );


    let title =
        date.toLocaleDateString(
            getLocale(),
            {
                month: "long",
                year: "numeric"
            }
        );


    /*
        Finnish month names normally begin
        with a lowercase letter.
        Capitalize for the visual heading.
    */

    return title.charAt(0).toUpperCase()
        + title.slice(1);

}



/* =========================================================
   CALENDAR
========================================================= */

function drawCalendar() {

    calendarDays.innerHTML =
        "";


    const year =
        displayedDate.getFullYear();


    const month =
        displayedDate.getMonth();


    monthTitle.textContent =
        getMonthTitle(
            year,
            month
        );


    /*
        JavaScript Sunday = 0.
        We want Monday = 0.
    */

    const firstDay =
        new Date(
            year,
            month,
            1
        ).getDay();


    const mondayFirst =
        firstDay === 0
            ? 6
            : firstDay - 1;


    const daysInMonth =
        new Date(
            year,
            month + 1,
            0
        ).getDate();



    /*
        Empty cells before first day.
    */

    for (
        let i = 0;
        i < mondayFirst;
        i++
    ) {

        const empty =
            document.createElement(
                "div"
            );

        empty.className =
            "calendar-day empty";

        calendarDays.appendChild(
            empty
        );

    }



    /*
        Actual days.
    */

    for (
        let day = 1;
        day <= daysInMonth;
        day++
    ) {

        const button =
            document.createElement(
                "button"
            );


        button.type =
            "button";


        button.className =
            "calendar-day";


        button.textContent =
            day;


        const date =
            new Date(
                year,
                month,
                day
            );


        date.setHours(
            0,
            0,
            0,
            0
        );

        const dateKey =
            `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;


        const openingException =
            openingExceptionsData.find(
                exception =>
                    exception.exception_date ===
                    dateKey
            );


        const bookingBlocked =
            openingException &&
            openingException.blocks_booking === true;


        if (bookingBlocked) {

            button.classList.add(
                "closed-day"
            );

            button.disabled =
                true;


            const message =
                currentLanguage === "fi"
                    ? openingException.message_fi
                    : openingException.message_en;


            button.title =
                message ||
                (
                    currentLanguage === "fi"
                        ? "Ei varattavissa"
                        : "Not available"
                );
        }

        /*
            Today
        */

        if (
            date.getTime() ===
            today.getTime()
        ) {

            button.classList.add(
                "today"
            );

        }



        /*
            Past dates
        */

        if (
            date < today || date > lastBookingDate
        ) {

            button.classList.add(
                "past"
            );

            button.disabled =
                true;

        }



        /*
            Selected date
        */

        if (
            selectedDate &&
            date.getTime() ===
            selectedDate.getTime()
        ) {

            button.classList.add(
                "selected"
            );

        }



        /*
            Click
        */

       if (
    date >= today && date <= lastBookingDate &&
    !bookingBlocked
) {

    button.addEventListener(
                "click",
                () => {

                    if (giftBusy) return;
                    selectedDate =
                        new Date(
                            date
                        );

                    bookingSelection = null;
                    checkoutStage = "select";
                    paymentOutcome = "";
                    drawCalendar();
                    loadAvailability();

                }
            );

        }


        calendarDays.appendChild(
            button
        );

    }

}



/* =========================================================
   MONTH NAVIGATION
========================================================= */

previousMonth.addEventListener(
    "click",
    () => {

        const previous =
            new Date(
                displayedDate
                    .getFullYear(),

                displayedDate
                    .getMonth() - 1,

                1
            );


        const currentMonth =
            new Date(
                today.getFullYear(),
                today.getMonth(),
                1
            );


        if (
            previous <
            currentMonth
        ) {

            return;

        }


        displayedDate =
            previous;


        drawCalendar();

    }
);



nextMonth.addEventListener(
    "click",
    () => {

        const next = new Date(displayedDate.getFullYear(), displayedDate.getMonth()+1, 1);
        if (next > lastBookingDate) return;
        displayedDate = next;


        drawCalendar();

    }
);



/* =========================================================
   TIME GENERATION
========================================================= */

function createTimeSlots() {

    const slots = [];


    if (!selectedDate) {
        return slots;
    }


    const year =
        selectedDate.getFullYear();

    const month =
        String(
            selectedDate.getMonth() + 1
        ).padStart(2, "0");

    const dayOfMonth =
        String(
            selectedDate.getDate()
        ).padStart(2, "0");


    const dateKey =
        `${year}-${month}-${dayOfMonth}`;


    const exception =
        openingExceptionsData.find(
            item =>
                item.exception_date ===
                dateKey
        );


    /* Päivä kokonaan estetty */

    if (
        exception &&
        exception.blocks_booking === true
    ) {
        return slots;
    }


    /* Suljettu tai yksityistilaisuus */

    if (
    exception &&
    exception.exception_type === "closed"
) {
    return slots;
}


    let opensAt;
    let closesAt;
    let closesNextDay;


    /* Poikkeavat aukioloajat */

    if (
        exception &&
        exception.exception_type === "custom_hours"
    ) {

        opensAt =
            exception.opens_at;

        closesAt =
            exception.closes_at;

        closesNextDay =
            exception.closes_next_day;

    } else {

        /* Normaalit aukioloajat Supabasesta */

        const weekday =
            selectedDate.getDay();


        const normalHours =
            openingHoursData.find(
                item =>
                    Number(item.weekday) ===
                    weekday
            );


        if (
            !normalHours ||
            normalHours.closed === true
        ) {
            return slots;
        }


        opensAt =
            normalHours.opens_at;

        closesAt =
            normalHours.closes_at;

        closesNextDay =
            normalHours.closes_next_day;
    }


    if (
        !opensAt ||
        !closesAt
    ) {
        return slots;
    }


    const openingMinutes =
        timeToMinutes(
            opensAt
        );


    let closingMinutes =
        timeToMinutes(
            closesAt
        );


    if (
        closesNextDay === true ||
        closingMinutes <= openingMinutes
    ) {
        closingMinutes +=
            24 * 60;
    }


    const latestStart =
        closingMinutes - 15;


    for (
        let minutes = openingMinutes;
        minutes <= latestStart;
        minutes += 15
    ) {

        let displayMinutes =
            minutes;


        if (
            displayMinutes >=
            24 * 60
        ) {
            displayMinutes -=
                24 * 60;
        }


        const hours =
            Math.floor(
                displayMinutes / 60
            );


        const mins =
            displayMinutes % 60;


        const hourText =
            String(hours)
                .padStart(
                    2,
                    "0"
                );


        const minuteText =
            String(mins)
                .padStart(
                    2,
                    "0"
                );


        slots.push(
            `${hourText}:${minuteText}`
        );
    }


    return slots;
}


/* =========================================================
   PRICE
========================================================= */

function getHourlyPrice(
    roomId,
    date,
    startTime
) {

    const day =
        date.getDay();


    let dayGroup;

    if (
        day >= 1 &&
        day <= 4
    ) {

        dayGroup = "mon_thu";

    } else if (day === 5) {

        dayGroup = "fri";

    } else if (day === 6) {

        dayGroup = "sat";

    } else {

        dayGroup = "sun";
    }


    const startMinutes =
        bookingTimeToMinutes(
            startTime
        );


    const rule =
        pricingRules.find(
            pricingRule => {

                if (
                    Number(pricingRule.room_id) !==
                    Number(roomId)
                ) {
                    return false;
                }


                if (
                    pricingRule.day_group !==
                    dayGroup
                ) {
                    return false;
                }


                const ruleStart =
                    bookingTimeToMinutes(
                        pricingRule.start_time
                    );


                let ruleEnd =
                    bookingTimeToMinutes(
                        pricingRule.end_time
                    );


                if (ruleEnd <= ruleStart) {
                    ruleEnd += 24 * 60;
                }


                return (
                    startMinutes >= ruleStart &&
                    startMinutes < ruleEnd
                );
            }
        );


    if (!rule) {
        return 0;
    }


    return Number(rule.price);
}



/* Read-only booking availability; no customer details. */
async function loadAvailability() {
    if (!selectedDate) return;
    const request = ++availabilityRequest;
    availabilityState = "loading";
    availability = [];
    drawRooms();
    try {
        const dateKey = bookingDateKey(selectedDate);
        let query = supabaseClient.from("booking_availability")
            .select("room_id,booking_date,start_time,end_time,is_test").eq("booking_date",dateKey);
        if (!includeTestBookings) query = query.eq("is_test",false);
        const {data,error} = await query;
        if (request !== availabilityRequest) return;
        if (error) throw error;
        availability = data || [];
        availabilityState = "ready";
    } catch (err) {
        if (request !== availabilityRequest) return;
        console.error("Availability unavailable",err);
        availabilityState = "error";
    }
    drawRooms();
}
function getOccupancy(roomId) {
    return availability.filter(r => String(r.room_id) === String(roomId))
        .map(r => ({start:r.start_time,end:r.end_time}));
}

/* =========================================================
   TIME HELPERS
========================================================= */

function timeToMinutes(time) {

    const [hours, minutes] =
        time
            .split(":")
            .map(Number);

    return hours * 60 + minutes;
}


function normalizeMinutes(minutes) {

    /*
        Times after midnight belong to the same
        karaoke evening.

        Example:
        01:00 becomes 25:00 internally.
    */

    if (minutes < 6 * 60) {
        return minutes + 24 * 60;
    }

    return minutes;
}


function bookingTimeToMinutes(time) {

    return normalizeMinutes(
        timeToMinutes(time)
    );
}



/* =========================================================
   SLOT STATUS
========================================================= */

// Use the venue's local date, including the following morning of a late-night booking.
function isElapsedBookingSlot(time, clock = helsinkiClock()) {
    if (!selectedDate) return false;
    const minutes = bookingTimeToMinutes(time);
    const actualDate = new Date(selectedDate);
    actualDate.setDate(actualDate.getDate() + Math.floor(minutes / 1440));
    const dateKey = bookingDateKey(actualDate);
    const nowKey = bookingDateKey(clock.date);
    return dateKey < nowKey || (dateKey === nowKey && minutes % 1440 < clock.minutes);
}
function getVisibleTimeSlots(slots = createTimeSlots(), clock = helsinkiClock()) {
    return slots.filter(time => !isElapsedBookingSlot(time, clock));
}

function getSlotStatus(
    roomId,
    time
) {

    const slotMinutes =
        bookingTimeToMinutes(time);
    if (isElapsedBookingSlot(time)) return "booked";

    /* =====================================================
       PRIVATE EVENT
       Blocks the whole venue only during the selected time.
    ===================================================== */

    if (selectedDate) {

        const year =
            selectedDate.getFullYear();

        const month =
            String(
                selectedDate.getMonth() + 1
            ).padStart(2, "0");

        const day =
            String(
                selectedDate.getDate()
            ).padStart(2, "0");


        const dateKey =
            `${year}-${month}-${day}`;


        const privateEvent =
            openingExceptionsData.find(
                exception =>
                    exception.exception_date === dateKey &&
                    exception.exception_type === "private_event"
            );


        if (
            privateEvent &&
            privateEvent.blocked_from &&
            privateEvent.blocked_until
        ) {

            const eventStart =
                bookingTimeToMinutes(
                    privateEvent.blocked_from
                );


            let eventEnd =
                bookingTimeToMinutes(
                    privateEvent.blocked_until
                );


            if (eventEnd <= eventStart) {
                eventEnd += 24 * 60;
            }


            if (
                slotMinutes >= eventStart &&
                slotMinutes < eventEnd
            ) {

                return "booked";
            }
        }
    }
   
    const bookings =
        getOccupancy(roomId);


    for (const booking of bookings) {

        const start =
            bookingTimeToMinutes(
                booking.start
            );

        let end =
            bookingTimeToMinutes(
                booking.end
            );


        if (end <= start) {
            end += 24 * 60;
        }


        /*
            Actual customer booking.
        */

        if (
            slotMinutes >= start &&
            slotMinutes < end
        ) {
            return "booked";
        }


        /*
            15-minute cleaning / changeover
            immediately BEFORE the booking.
        */

        if (
            slotMinutes >= start - 15 &&
            slotMinutes < start
        ) {
            return "cleaning";
        }


        /*
            15-minute cleaning / changeover
            immediately AFTER the booking.
        */

        if (
            slotMinutes >= end &&
            slotMinutes < end + 15
        ) {
            return "cleaning";
        }

    }


    return "available";
}



function isBooked(
    roomId,
    time
) {

    return getSlotStatus(
        roomId,
        time
    ) !== "available";
}




/* =========================================================
   ROOMS
========================================================= */

const mobileRoomPicker = document.getElementById("mobileRoomPicker");
const mobileRoomTrigger = document.getElementById("mobileRoomTrigger");
const mobileRoomOptions = document.getElementById("mobileRoomOptions");
const mobileRoomName = document.getElementById("mobileRoomName");
const mobileRoomCapacity = document.getElementById("mobileRoomCapacity");
const mobileRoomImage = document.getElementById("mobileRoomImage");
const mobileRoomMedia = matchMedia("(max-width:760px)");
const mobileRoomColors = new Map([
    ["hongdae", "#54a3ff"], ["gangnam", "#36c88c"], ["seoul", "#ff008c"]
]);

function roomPickerAccent(room) {
    return mobileRoomColors.get(String(room.title || "").trim().toLowerCase()) || "var(--gold)";
}
function roomPickerCapacity(room) {
    const capacity = Number(room.guests);
    return capacity > 0
        ? `${getTranslation("upTo")} ${capacity} ${getTranslation("guests")}`
        : "";
}
function setRoomPickerImage(img, room) {
    const src = room.image || "";
    img.hidden = !src;
    if (src) {
        if (img.getAttribute("src") !== src) img.setAttribute("src", src);
    } else {
        img.removeAttribute("src");
    }
}
function setMobileRoomMenu(open, restoreFocus = false) {
    const expanded = !!open && !mobileRoomPicker.hidden && !mobileRoomTrigger.disabled && mobileRoomMedia.matches;
    mobileRoomTrigger.setAttribute("aria-expanded", String(expanded));
    mobileRoomOptions.hidden = !expanded;
    if (restoreFocus && !mobileRoomPicker.hidden && !mobileRoomTrigger.disabled && mobileRoomMedia.matches) {
        mobileRoomTrigger.focus({preventScroll:true});
    }
}
function updateMobileRoomPicker() {
    const room = rooms.find(r => String(r.id) === mobileRoomId);
    if (!room || mobileRoomPicker.hidden) return;
    mobileRoomName.textContent = room.title || "";
    mobileRoomCapacity.textContent = roomPickerCapacity(room);
    mobileRoomCapacity.hidden = !mobileRoomCapacity.textContent;
    mobileRoomTrigger.style.setProperty("--room-picker-accent", roomPickerAccent(room));
    setRoomPickerImage(mobileRoomImage, room);
    for (const option of mobileRoomOptions.querySelectorAll("button[data-room-id]")) {
        const selected = option.dataset.roomId === mobileRoomId;
        option.setAttribute("aria-pressed", String(selected));
    }
}

function chooseMobileRoom(next) {
    if (giftBusy || !rooms.some(room => String(room.id) === next)) return;
    setMobileRoomMenu(false, true);
    mobileRoomId = next;
    if (bookingSelection && String(bookingSelection.roomId) !== next) {
        // A different room must never inherit the previous room's time, price or gift-card quote.
        bookingSelection = null;
        checkoutStage = "select";
        paymentOutcome = "";
    }
    syncBookingSelection();
}

function renderMobileRoomPicker(hasTimes = true) {
    const ready = !!selectedDate && !bookingDataFailed && availabilityState === "ready" && rooms.length > 0 && hasTimes;
    setMobileRoomMenu(false);
    mobileRoomPicker.hidden = !ready;
    mobileRoomOptions.replaceChildren();
    if (!ready) {
        roomsGrid.classList.remove("mobile-room-filtered");
        return;
    }
    const selectedId = bookingSelection ? String(bookingSelection.roomId) : mobileRoomId;
    mobileRoomId = rooms.some(room => String(room.id) === selectedId)
        ? selectedId : String(rooms[0].id);
    for (const room of rooms) {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "mobile-room-option";
        option.dataset.roomId = String(room.id);
        option.style.setProperty("--room-picker-accent", roomPickerAccent(room));
        option.disabled = giftBusy;
        const thumb = document.createElement("span");
        thumb.className = "mobile-room-thumb";
        thumb.setAttribute("aria-hidden", "true");
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        setRoomPickerImage(img, room);
        thumb.append(img);
        const copy = document.createElement("span");
        copy.className = "mobile-room-copy";
        const name = document.createElement("span");
        name.className = "mobile-room-name";
        name.textContent = room.title || "";
        const capacity = document.createElement("span");
        capacity.className = "mobile-room-capacity";
        capacity.textContent = roomPickerCapacity(room);
        capacity.hidden = !capacity.textContent;
        copy.append(name, capacity);
        const check = document.createElement("span");
        check.className = "mobile-room-check";
        check.setAttribute("aria-hidden", "true");
        option.append(thumb, copy, check);
        option.addEventListener("click", () => chooseMobileRoom(String(room.id)));
        mobileRoomOptions.append(option);
    }
    mobileRoomTrigger.disabled = giftBusy;
    updateMobileRoomPicker();
}

function applyMobileRoomFilter() {
    const active = !mobileRoomPicker.hidden && !!mobileRoomId;
    roomsGrid.classList.toggle("mobile-room-filtered", active);
    if (active) updateMobileRoomPicker();
    for (const card of roomsGrid.querySelectorAll(".room-card")) {
        card.classList.toggle("mobile-room-active", active && card.dataset.roomId === mobileRoomId);
    }
}

mobileRoomTrigger.addEventListener("click", event => {
    if (giftBusy) return;
    const opening = mobileRoomOptions.hidden;
    setMobileRoomMenu(opening);
    if (opening && event.detail === 0 && !mobileRoomOptions.hidden) {
        mobileRoomOptions.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
});
mobileRoomPicker.addEventListener("keydown", event => {
    if (event.key === "Escape" && !mobileRoomOptions.hidden) {
        event.preventDefault();
        setMobileRoomMenu(false, true);
    }
});
document.addEventListener("click", event => {
    if (!mobileRoomOptions.hidden && !mobileRoomPicker.contains(event.target)) setMobileRoomMenu(false);
});
mobileRoomMedia.addEventListener?.("change", () => setMobileRoomMenu(false));

function setMobileRoomPickerBusy(busy) {
    mobileRoomTrigger.disabled = !!busy;
    for (const option of mobileRoomOptions.querySelectorAll("button[data-room-id]")) option.disabled = !!busy;
    if (busy) setMobileRoomMenu(false);
}

function drawRooms() {

    const daySlots = createTimeSlots();
    const slots = getVisibleTimeSlots(daySlots);
    lastRenderedSlotKey = slots.join(",");
    renderMobileRoomPicker(slots.length > 0);

    if (!selectedDate) {

        selectedDateTitle.textContent =
            getTranslation("selectDate");

        roomsGrid.innerHTML = "";
        renderCheckout();
        return;
    }


    const dateText =
        selectedDate.toLocaleDateString(
            getLocale(),
            {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric"
            }
        );


    selectedDateTitle.textContent =
        dateText.charAt(0).toUpperCase()
        + dateText.slice(1);


    roomsGrid.innerHTML = "";
    if (bookingDataFailed || availabilityState !== "ready") {
        const message = document.createElement("p");
        message.className = "booking-status";
        message.textContent = bookingDataFailed ? tr("dataError") : tr(availabilityState === "error" ? "availabilityError" : "loading");
        roomsGrid.append(message);
        if (availabilityState === "error" && !bookingDataFailed) {
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "checkout-secondary";
            retry.textContent = tr("retry");
            retry.addEventListener("click",loadAvailability);
            roomsGrid.append(retry);
        }
        renderCheckout();
        return;
    }
    if (!slots.length || !rooms.length) {
        const message = document.createElement("p");
        message.className = "booking-status";
        message.textContent = tr(daySlots.length && !slots.length && rooms.length ? "elapsedTimes" : "closed");
        roomsGrid.append(message);
        syncBookingSelection();
        return;
    }

    rooms.forEach(room => {

        const card =
            document.createElement("article");


        card.className = "room-card";
        card.dataset.roomId = room.id;


        const capacityText =
            currentLanguage === "fi"
                ? `Enintään ${room.guests} henkilöä`
                : `Up to ${room.guests} guests`;



        card.innerHTML = `

            <img
                class="room-image"
                alt=""
            >

            <div class="room-info">

                <h3></h3>

                <div class="room-meta">
                    ${capacityText}
                </div>


            </div>


            <div class="time-slots">

                <div class="time-header">

                    <h4>
                        ${getTranslation("availableTimes")}
                    </h4>

                    <div class="selected-total">
                        ${getTranslation("total")} €0
                    </div>

                </div>

                <div class="time-grid">
                </div>

            </div>
        `;


        // Hallintapaneelista tulevat huonetiedot ovat tekstiä, eivät HTML:ää.
        const roomImage = card.querySelector(".room-image");
        roomImage.src = room.image || "";
        roomImage.alt = room.title || "";
        card.querySelector(".room-info h3").textContent = room.title || "";

        const timeGrid =
            card.querySelector(".time-grid");


        slots.forEach(time => {

            const button =
                document.createElement("button");


            button.type = "button";
            button.className = "time-slot";
            button.textContent = time;
            button.dataset.time = time;


            const slotStatus =
                getSlotStatus(
                    room.id,
                    time
                );


            /*
                ACTUAL EXISTING BOOKING
            */

            if (slotStatus === "booked") {

                button.classList.add("booked");

                button.textContent = "×";

                button.disabled = true;
            }


            /*
                CLEANING / CHANGEOVER TIME
            */

            else if (slotStatus === "cleaning") {

                button.classList.add("cleaning");

                button.textContent = "○";

                button.disabled = true;
            }


            /*
                AVAILABLE TIME
            */

            else {

                button.addEventListener(
                    "click",
                    () => {

                        selectTime(
                            room,
                            time,
                            button
                        );
                    }
                );
            }


            timeGrid.appendChild(button);
        });


        roomsGrid.appendChild(card);
    });
    syncBookingSelection();
}


/* =========================================================
   UPDATE ROOM SELECTION
========================================================= */

function updateRoomSelection(
    roomId
) {

    const roomCard =
        document.querySelector(
            `.room-card[data-room-id="${roomId}"]`
        );


    if (
        !roomCard ||
        !selectedDate
    ) {

        return;

    }


    const timeButtons =
        Array.from(
            roomCard.querySelectorAll(
                ".time-slot"
            )
        );



    /*
        Remove old displayed prices.
    */

    timeButtons.forEach(
        button => {

            const oldPrice =
                button.querySelector(
                    ".selected-price"
                );


            if (oldPrice) {
                oldPrice.remove();
            }

        }
    );



    /*
        Selected 15-minute slots.
    */

    const selectedButtons =
        timeButtons.filter(
            button =>
                button.classList.contains(
                    "selected"
                )
        );


    let total = 0;



    /*
        Every four selected 15-minute
        slots = one hour.
    */

    for (
        let i = 0;
        i < selectedButtons.length;
        i += 4
    ) {

        const hourButtons =
            selectedButtons.slice(
                i,
                i + 4
            );


        if (
            hourButtons.length !== 4
        ) {

            continue;

        }


        const firstButton =
            hourButtons[0];


        const startTime =
            firstButton.dataset.time;


        const price =
            getHourlyPrice(
                roomId,
                selectedDate,
                startTime
            );


        total +=
            price;



        const priceElement =
            document.createElement(
                "small"
            );


        priceElement.className =
            "selected-price";


        priceElement.textContent =
            money(price);


        firstButton.appendChild(
            priceElement
        );

    }



    /*
        Update total.
    */

    const totalElement =
        roomCard.querySelector(
            ".selected-total"
        );


    if (totalElement) {

        totalElement.textContent =
            `${getTranslation("total")} ${money(total)}`;

    }

}



/* =========================================================
   SELECT TIME

   Existing booking behaviour is retained:
   four 15-minute slots = one hour.
========================================================= */

function selectionQuote(roomId, start, hours) {
    if (!selectedDate || availabilityState !== "ready" || bookingDataFailed || !Number.isInteger(hours) || hours < 1) return null;
    const room = rooms.find(r => String(r.id) === String(roomId));
    const slots = createTimeSlots();
    const idx = slots.indexOf(start);
    if (!room || idx < 0 || idx+hours*4 > slots.length) return null;
    const requested = slots.slice(idx,idx+hours*4);
    if (requested.some(t=>getSlotStatus(room.id,t)!=="available")) return null;
    const prices = [];
    for (let h=0;h<hours;h++) {
        const price = getHourlyPrice(room.id,selectedDate,requested[h*4]);
        if (!Number.isFinite(price) || price<=0) return null;
        prices.push(price);
    }
    const end = bookingTimeToMinutes(start) + hours*60;
    const timeLabel = m => String(Math.floor(m/60)%24).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
    return {room, start, hours, requested, prices, end:timeLabel(end), nextDay:end>=1440, startsNextDay:bookingTimeToMinutes(start)>=1440, total: prices.reduce((a,b)=>a+b,0)};
}
function selectTime(room,time,button) {
    if (button.disabled || giftBusy) return;
    const old = bookingSelection;
    if (old && String(old.roomId)===String(room.id)) {
        const quote=selectionQuote(old.roomId,old.start,old.hours);
        if(quote) {
            const nextStartMinutes=bookingTimeToMinutes(old.start)+old.hours*60;
            if (bookingTimeToMinutes(time)===nextStartMinutes && selectionQuote(room.id,old.start,old.hours+1)) {
                bookingSelection = {...old,hours:old.hours+1};
            } else if (quote.requested.includes(time)) {
                // Clicking an already selected hour keeps only the preceding whole hours.
                const h=Math.floor(quote.requested.indexOf(time)/4);
                bookingSelection=h===0?null:{...old,hours:h};
            } else {
                if (!selectionQuote(room.id,time,1)) { showSelectionNotice(); return; }
                bookingSelection={roomId:room.id,start:time,hours:1};
            }
        }
    } else {
        if (!selectionQuote(room.id,time,1)) { showSelectionNotice(); return; }
        bookingSelection={roomId:room.id,start:time,hours:1};
    }
    mobileRoomId = String(room.id);
    checkoutStage="select";
    paymentOutcome="";
    syncBookingSelection();
}
function syncBookingSelection() {
    let quote = bookingSelection && selectionQuote(bookingSelection.roomId,bookingSelection.start,bookingSelection.hours);
    if (!quote) {bookingSelection=null; checkoutStage="select";}
    if (quote) mobileRoomId = String(quote.room.id);
    applyMobileRoomFilter();
    document.querySelectorAll(".room-card").forEach(card=>{
        const chosen = quote && String(quote.room.id)===card.dataset.roomId;
        card.querySelectorAll(".time-slot").forEach(button=>{
            const selected=!!(chosen && quote.requested.includes(button.dataset.time));
            button.classList.toggle("selected",selected);
            button.setAttribute("aria-pressed",String(selected));
        });
        updateRoomSelection(card.dataset.roomId);
    });
    renderCheckout();
}
function showSelectionNotice() {
    const el=document.getElementById("checkout-notice");
    el.textContent=tr("invalidStart");
    el.hidden=false;
}
function adjustDuration(delta) {
    if(!bookingSelection || giftBusy) return;
    const hours=bookingSelection.hours+delta;
    if(hours<1 || !selectionQuote(bookingSelection.roomId,bookingSelection.start,hours)) return;
    bookingSelection={...bookingSelection,hours};
    checkoutStage="select";
    paymentOutcome="";
    syncBookingSelection();
}

/* =========================================================
   LANGUAGE BUTTONS
========================================================= */

document
    .querySelectorAll(".lang-btn")
    .forEach(button => {

        button.addEventListener(
            "click",
            () => {

                setLanguage(
                    button.dataset.lang
                );

            }
        );

    });



/* =========================================================
   INITIAL DRAW
========================================================= */

async function initializeBooking() {

    currentLanguage =
        getInitialLanguage();

    await loadRoomsFromSupabase();

    await loadPricingRulesFromSupabase();

    await loadOpeningCalendarData();

    setLanguage(
        currentLanguage
    );
}



/* CHECKOUT PREVIEW: no personal details are persisted or sent, no money is collected. */
const checkoutText = {
 fi: {
  banner: "Verkkovaraukset avautuvat myöhemmin. Voit tutustua varauspolkuun ilman oikeita varauksia tai maksuja.",
  bookingLabel:"VARAUKSEN YHTEENVETO", previewNote:"Esikatselu – käytä vain esimerkkitietoja. Tästä ei synny oikeaa varausta eikä maksua.",
  stepSelect:"1. Huone ja aika",stepContact:"2. Yhteystiedot",stepReview:"3. Maksu",stepResult:"4. Vahvistus",
  selectionHelp:"Voit muuttaa kestoa tunnin kerrallaan tai valita toisen huoneen. Varaus vahvistetaan käyttöönoton jälkeen vasta onnistuneesta verkkomaksusta.",
  continue:"Jatka varaukseen →", contactTitle:"Varaajan yhteystiedot", name:"Nimi",email:"Sähköposti",phone:"Puhelin (valinnainen)",party:"Henkilömäärä",
  fillDemo:"Täytä esimerkkitiedot",back:"Takaisin",review:"Tarkista varaus →",reviewTitle:"Tarkista varauksesi",
  paymentTitle:"Verkkomaksun esikatselu",paymentHelp:"Maksupalvelua ei ole kytketty. Kokeile kumpaakin maksutulosta ilman maksukorttia tai veloitusta.",
  simulateSuccess:"Simuloi onnistunut maksu",simulateFailure:"Simuloi epäonnistunut maksu",editContact:"Muokkaa yhteystietoja",
  backToPayment:"Takaisin maksuvaiheeseen",newBooking:"Aloita alusta",date:"Päivä",time:"Aika",duration:"Kesto",total:"Yhteensä",clear:"Tyhjennä",
  selectTitle:"Varausvalintasi.",contactHeading:"Yhteystiedot.",reviewHeading:"Viimeistele varaus.",resultHeading:"Maksun tulos.",
  successTitle:"Onnistunut maksu (esikatselu)",successCopy:"Kun oikea maksupalvelu on käytössä, varaus vahvistetaan palvelimella varmistetun maksun jälkeen. Tässä esikatselussa varausta ei tallennettu eikä maksua veloitettu.",
  failureTitle:"Maksu epäonnistui (esikatselu)",failureCopy:"Varausta ei vahvistettu eikä maksua veloitettu. Voit palata maksuvaiheeseen ja yrittää uudelleen.",
  giftLabel:"Lahjakortti",giftApply:"Käytä",giftRemove:"Poista lahjakortti",giftDue:"Maksettavaa jäljellä",giftInvalid:"Koodi ei kelpaa, saldo on loppunut tai kortti on vanhentunut.",giftError:"Lahjakorttia ei voitu tarkistaa. Yritä uudelleen.",giftBusy:"Tarkistetaan…",giftApplied:"Testilahjakortti käytössä. Saldo",giftNoBalance:"Kortissa ei ole tähän varaukseen käytettävää saldoa.",giftSuccess:"Simuloitu lahjakorttimaksu onnistui. Testisaldoa jäljellä:",giftFull:"Simuloi lahjakorttimaksu",giftPartial:"Simuloi maksu lahjakortilla ja verkossa",giftFailed:"Maksu ei onnistunut. Testisaldoa ei vähennetty tässä epäonnistumissimulaatiossa.",giftUncertain:"Testilunastuksen tulosta ei voitu vahvistaa. Yritä uudelleen samalla valinnalla.",
  invalidStart:"Tästä ajasta ei ole saatavilla kokonaista tuntia. Valitse toinen aloitusaika.",loading:"Tarkistetaan vapaita aikoja…",availabilityError:"Vapaita aikoja ei voitu tarkistaa. Yritä uudelleen.",dataError:"Varaustietojen lataaminen epäonnistui. Päivitä sivu.",retry:"Yritä uudelleen",closed:"Tälle päivälle ei löytynyt varattavia aikoja.",elapsedTimes:"Kaikki tämän päivän kellonajat ovat jo menneet. Valitse toinen päivä.",nextDay:"seuraavana päivänä",hour:"h",unset:"–",testAvailability:"Esikatselukalenteri näyttää myös testivaraukset."
 },
 en: {
  banner:"Online bookings will open later. Explore the booking flow without making an actual reservation or payment.",
  bookingLabel:"BOOKING SUMMARY",previewNote:"Preview – use sample details only. No actual booking or payment will be created.",
  stepSelect:"1. Room & time",stepContact:"2. Contact details",stepReview:"3. Payment",stepResult:"4. Confirmation",
  selectionHelp:"Adjust the duration in whole hours or choose another room. Once launched, a reservation is confirmed only after a successful online payment.",
  continue:"Continue to booking →",contactTitle:"Booking contact details",name:"Name",email:"Email",phone:"Phone (optional)",party:"Number of guests",
  fillDemo:"Fill sample details",back:"Back",review:"Review booking →",reviewTitle:"Review your booking",
  paymentTitle:"Online payment preview",paymentHelp:"A payment provider is not connected. Try either payment outcome without a card or charge.",
  simulateSuccess:"Simulate successful payment",simulateFailure:"Simulate failed payment",editContact:"Edit contact details",
  backToPayment:"Back to payment",newBooking:"Start over",date:"Date",time:"Time",duration:"Duration",total:"Total",clear:"Clear",
  selectTitle:"Your selection.",contactHeading:"Contact details.",reviewHeading:"Complete your booking.",resultHeading:"Payment result.",
  successTitle:"Successful payment (preview)",successCopy:"Once the live payment service is connected, reservations are confirmed after the server verifies the payment. No reservation was saved and nothing was charged in this preview.",
  failureTitle:"Failed payment (preview)",failureCopy:"No reservation was confirmed and nothing was charged. You can return to the payment step and try again.",
  giftLabel:"Gift card",giftApply:"Apply",giftRemove:"Remove gift card",giftDue:"Remaining to pay",giftInvalid:"The code is invalid, used up or expired.",giftError:"Unable to check the gift card. Try again.",giftBusy:"Checking…",giftApplied:"Test gift card applied. Balance",giftNoBalance:"No usable balance for this booking.",giftSuccess:"Simulated gift card payment succeeded. Remaining test balance:",giftFull:"Simulate gift card payment",giftPartial:"Simulate gift card and online payment",giftFailed:"Payment failed. No test balance was used for this failed simulation.",giftUncertain:"The test redemption could not be verified. Retry the same selection.",
  invalidStart:"A full hour is not available from this time. Choose another start time.",loading:"Checking availability…",availabilityError:"Availability could not be checked. Try again.",dataError:"Booking data could not be loaded. Refresh the page.",retry:"Try again",closed:"No booking times are available on this date.",elapsedTimes:"All start times for this date have passed. Choose another date.",nextDay:"next day",hour:"h",unset:"–",testAvailability:"The preview calendar also includes test bookings."
 }
};
function tr(key) { return checkoutText[currentLanguage][key] || key; }
const ce = id => document.getElementById(id);
const money = amount => new Intl.NumberFormat(currentLanguage==="fi"?"fi-FI":"en-GB",{style:"currency",currency:"EUR"}).format(amount);
let giftApplied=null,giftBusy=false,giftErrorKey="",giftResult=null,giftVersion=0;
function quoteKey(q){return bookingDateKey(selectedDate)+"|"+q.room.id+"|"+q.start+"|"+q.hours+"|"+q.total;}
function giftPlan(q,card){
 if(card.kind==="money"){const units=Math.min(Math.round(q.total*100),card.balance_units);return {units,credit:units/100};}
 if(card.kind==="hours"){const units=Math.min(q.hours,card.balance_units);return {units,credit:q.prices.slice(0,units).reduce((a,b)=>a+b,0)};}
 return {units:0,credit:0};
}
function giftValue(kind,units){return kind==="money"?money(units/100):units+" h";}
function clearGift(){giftApplied=null;giftResult=null;giftErrorKey="";giftVersion++;giftBusy=false;ce("checkout-gift-code").value="";}
function renderGift(q){
 if(!q){clearGift();ce("checkout-gift-summary").hidden=true;return;}
 if(giftApplied&&giftApplied.key!==quoteKey(q))clearGift();
 const g=giftApplied;ce("checkout-gift-summary").hidden=!g;
 ce("checkout-gift-code").disabled=giftBusy||!!g;
 ce("checkout-gift-code").placeholder="SB-XXXXXX-XXXXXX-XXXXXX-XXXXXX";
 ce("checkout-gift-apply").disabled=giftBusy||!!g;
 ce("checkout-gift-apply").textContent=tr(giftBusy?"giftBusy":"giftApply");
 ce("checkout-gift-remove").hidden=!g;ce("checkout-gift-remove").disabled=giftBusy;
 ce("checkout-success").disabled=giftBusy;ce("checkout-failure").disabled=giftBusy;ce("checkout-back-review").disabled=giftBusy;
 const feedback=ce("checkout-gift-feedback");feedback.hidden=!giftErrorKey&&!g;
 feedback.textContent=giftErrorKey?tr(giftErrorKey):g?tr("giftApplied")+": "+giftValue(g.kind,g.balance_units)+" · SB-••••-"+g.suffix:"";
 if(g){ce("checkout-gift-credit").textContent="−"+money(g.credit);ce("checkout-gift-due").textContent=money(Math.max(0,q.total-g.credit));ce("checkout-success").textContent=tr(g.credit+0.001>=q.total?"giftFull":"giftPartial");}
 if(checkoutStage==="result"&&giftResult&&paymentOutcome==="success"){
    ce("checkout-result-copy").textContent=tr("giftSuccess")+" "+giftValue(giftResult.kind,giftResult.balance_units)+". "+tr("successCopy");
 }else if(checkoutStage==="result"&&g&&paymentOutcome==="failure"){
    ce("checkout-result-copy").textContent=tr("giftFailed")+" "+tr("failureCopy");
 }
}
async function giftCall(body) {
 const {data,error}=await supabaseClient.functions.invoke("singbox-gift-card-test",{body});
 if(error)throw error;
 return data;
}
async function applyGift(){
 if(giftBusy||giftApplied||checkoutStage!=="review")return;
 const q=bookingSelection&&selectionQuote(bookingSelection.roomId,bookingSelection.start,bookingSelection.hours);
 if(!q)return;
 const code=ce("checkout-gift-code").value.trim();
 if(!code){giftErrorKey="giftInvalid";renderCheckout();return;}
 const v=++giftVersion;giftBusy=true;giftErrorKey="";renderCheckout();
 try{
   const card=await giftCall({action:"quote",code});
   if(v!==giftVersion||checkoutStage!=="review")return;
   if(!card?.ok||card.is_test!==true){giftErrorKey="giftInvalid";return;}
   const plan=giftPlan(q,card);
   if(plan.units<=0){giftErrorKey="giftNoBalance";return;}
   giftApplied={...card,...plan,code,key:quoteKey(q),request_id:crypto.randomUUID()};
   ce("checkout-gift-code").value="";
 }catch{if(v===giftVersion)giftErrorKey="giftError";}
 finally{if(v===giftVersion){giftBusy=false;renderCheckout();}}
}
async function simulateSuccessfulPayment(){
 if(giftBusy||checkoutStage!=="review")return;
 const q=bookingSelection&&selectionQuote(bookingSelection.roomId,bookingSelection.start,bookingSelection.hours);
 if(!q)return;
 if(giftApplied){
   const g=giftApplied,v=++giftVersion;
   giftBusy=true;giftErrorKey="";renderCheckout();
   try{
     const result=await giftCall({action:"consume",code:g.code,units:g.units,request_id:g.request_id});
     if(v!==giftVersion)return;
     if(!result?.ok||result.is_test!==true||result.used_units!==g.units){giftErrorKey="giftInvalid";return;}
     giftResult=result;giftApplied.code=null;
   }catch{if(v===giftVersion)giftErrorKey="giftUncertain";return;}
   finally{if(v===giftVersion){giftBusy=false;renderCheckout();}}
   if(v!==giftVersion||!giftResult)return;
 }
 paymentOutcome="success";goCheckout("result");
}
function timePlus(start, offset) {
 const n=bookingTimeToMinutes(start)+offset;
 return String(Math.floor(n/60)%24).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
}
function checkoutTime(quote) {
 return quote.start+(quote.startsNextDay?" ("+tr("nextDay")+")":"")+"–"+quote.end+(quote.nextDay&&!quote.startsNextDay?" ("+tr("nextDay")+")":"");
}
function renderCheckout() {
 document.querySelectorAll("[data-checkout]").forEach(el=>{el.textContent=tr(el.dataset.checkout);});
 if(includeTestBookings) document.querySelector(".checkout-preview-banner").textContent=tr("banner")+" "+tr("testAvailability");
 const q=bookingSelection && selectionQuote(bookingSelection.roomId,bookingSelection.start,bookingSelection.hours);
 setMobileRoomPickerBusy(giftBusy);
 ce("booking-checkout").hidden=!q;
 const showDock=!!q && checkoutStage==="select";
 ce("checkout-dock").hidden=!showDock;
 document.body.classList.toggle("has-booking-dock",showDock);
 ce("checkout-notice").hidden=true;
 if (!q) {clearGift();return;}
 ce("checkout-title").textContent=tr({select:"selectTitle",contact:"contactHeading",review:"reviewHeading",result:"resultHeading"}[checkoutStage]);
 const order=["select","contact","review","result"];
 for(const stage of order) {
    ce("checkout-stage-"+stage).hidden=stage!==checkoutStage;
    const step=ce("checkout-step-"+stage);
    step.classList.toggle("current",stage===checkoutStage);
    step.classList.toggle("complete",order.indexOf(stage)<order.indexOf(checkoutStage));
    if(stage===checkoutStage)step.setAttribute("aria-current","step");else step.removeAttribute("aria-current");
 }
 const date=selectedDate.toLocaleDateString(currentLanguage==="fi"?"fi-FI":"en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 ce("checkout-room").textContent=q.room.title;
 ce("checkout-image").src=q.room.image || "";
 ce("checkout-image").alt=q.room.title;
 ce("checkout-date").textContent=date;
 ce("checkout-time").textContent=checkoutTime(q);
 ce("checkout-duration").textContent=q.hours+" "+tr("hour");
 const party=ce("checkout-party");
 const capacity=Math.max(1,Math.min(100,Number(q.room.guests)||1));
 if(party.options.length!==capacity) {
    const old=Number(party.value)||1;
    party.replaceChildren(...Array.from({length:capacity},(_,i)=>new Option(String(i+1),String(i+1))));
    party.value=String(Math.min(old,capacity));
 }
 ce("checkout-party-summary").textContent=checkoutStage==="select"?tr("unset"):party.value;
 const breakdown=ce("checkout-prices");breakdown.replaceChildren();
 for(let i=0;i<q.prices.length;i++){
    const row=document.createElement("div"), time=document.createElement("span"), price=document.createElement("span");
    time.textContent=timePlus(q.start,i*60)+"–"+timePlus(q.start,(i+1)*60);
    price.textContent=money(q.prices[i]); row.append(time,price); breakdown.append(row);
 }
 ce("checkout-total").textContent=money(q.total);
 ce("dock-room").textContent=q.room.title;
 ce("dock-time").textContent=checkoutTime(q);
 ce("dock-duration").textContent=q.hours+" h";
 ce("dock-total").textContent=money(q.total);
 ce("checkout-minus").disabled=q.hours<=1;
 ce("checkout-plus").disabled=!selectionQuote(q.room.id,q.start,q.hours+1);
 ce("checkout-contact-summary").textContent=ce("checkout-name").value+" · "+ce("checkout-email").value+" · "+tr("party")+": "+party.value;
 if(checkoutStage==="result"){
   const ok=paymentOutcome==="success";
   ce("checkout-result").className="checkout-result "+(ok?"success":"failure");
   ce("checkout-result-title").textContent=tr(ok?"successTitle":"failureTitle");
   ce("checkout-result-copy").textContent=tr(ok?"successCopy":"failureCopy");
   ce("checkout-retry").hidden=ok;
 }
 renderGift(q);
}
function goCheckout(stage) {
 if(!bookingSelection || !selectionQuote(bookingSelection.roomId,bookingSelection.start,bookingSelection.hours)) {
    syncBookingSelection();return;
 }
 checkoutStage=stage;renderCheckout();
 ce("booking-checkout").scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
 ce("checkout-title").focus({preventScroll:true});
}
function clearCheckout() {
 bookingSelection=null;checkoutStage="select";paymentOutcome="";clearGift();
 ce("checkout-form").reset();
 syncBookingSelection();
}
ce("checkout-continue").addEventListener("click",()=>goCheckout("contact"));
ce("checkout-dock-next").addEventListener("click",()=>goCheckout("contact"));
ce("checkout-minus").addEventListener("click",()=>adjustDuration(-1));
ce("checkout-plus").addEventListener("click",()=>adjustDuration(1));
ce("checkout-clear").addEventListener("click",clearCheckout);
ce("checkout-back-contact").addEventListener("click",()=>goCheckout("select"));
ce("checkout-back-review").addEventListener("click",()=>goCheckout("contact"));
ce("checkout-fill").addEventListener("click",()=>{
 ce("checkout-name").value=currentLanguage==="fi"?"Testiasiakas":"Sample customer";
 ce("checkout-email").value="customer@example.com";
 ce("checkout-phone").value="";
 ce("checkout-party").value=String(Math.min(2,ce("checkout-party").options.length));
 renderCheckout();
});
ce("checkout-party").addEventListener("change",renderCheckout);
ce("checkout-form").addEventListener("submit",event=>{
 event.preventDefault();
 if(event.currentTarget.reportValidity())goCheckout("review");
});
ce("checkout-success").addEventListener("click",simulateSuccessfulPayment);
ce("checkout-gift-apply").addEventListener("click",applyGift);
ce("checkout-gift-remove").addEventListener("click",()=>{if(!giftBusy){clearGift();renderCheckout();}});
ce("checkout-gift-code").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();applyGift();}});
ce("checkout-failure").addEventListener("click",()=>{if(!giftBusy){paymentOutcome="failure";goCheckout("result");}});
ce("checkout-retry").addEventListener("click",()=>goCheckout("review"));
ce("checkout-reset").addEventListener("click",()=>{clearCheckout();ce("calendar").scrollIntoView({block:"start"});});


// Refresh elapsed times without interrupting an open room menu or checkout.
function refreshElapsedSlots() {
    if (document.visibilityState === "hidden" || !selectedDate || bookingDataFailed ||
        availabilityState !== "ready" || giftBusy || checkoutStage !== "select" ||
        !mobileRoomOptions.hidden) return;
    if (getVisibleTimeSlots().join(",") !== lastRenderedSlotKey) drawRooms();
}
setInterval(refreshElapsedSlots, 30000);
document.addEventListener("visibilitychange", refreshElapsedSlots);

initializeBooking();

