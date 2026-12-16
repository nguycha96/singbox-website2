/* =========================================================
   SiNG BOX NORAEBANG
   script-new.js
========================================================= */

/* =========================================================
   SUPABASE
========================================================= */

const SUPABASE_URL =
    "https://tikatiahzawstvrdqfix.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_ZfYe1fy7Dxu59HfTLSQ7Cw_EK0xGl34";

const supabaseClient =
    supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );


/* =========================================================
   PRODUCTS
========================================================= */

let products = [];


const menuCategories = [
    {
        id: "snacks",
        translationKey: "menu.snacks"
    },
    {
        id: "sweets",
        translationKey: "menu.sweets"
    },
    {
        id: "combos",
        translationKey: "menu.combos"
    },
    {
        id: "non_alcoholic",
        translationKey: "menu.soft"
    },
    {
        id: "alcohol",
        translationKey: "menu.alcohol"
    },
    {
        id: "hot_drinks",
        translationKey: "menu.hot"
    }
];


async function loadProductsFromSupabase() {

    const { data, error } = await supabaseClient
        .from("products")
        .select(
            "id, category, price, available, sort_order, name_fi, name_en"
        )
        .eq("available", true)
        .order("sort_order", {
            ascending: true
        });

    if (error) {

        console.error(
            "Could not load products:",
            error
        );

        return;
    }

    products = data;

    renderMenu(
        getInitialLanguage()
    );
}


function renderMenu(language) {

    const menuGrid =
        document.getElementById("menuGrid");

    if (!menuGrid) {
        return;
    }

    menuGrid.innerHTML = "";


    menuCategories.forEach((category) => {

        const categoryProducts =
            products.filter(
                (product) =>
                    product.category === category.id
            );


        if (categoryProducts.length === 0) {
            return;
        }


        const categoryElement =
            document.createElement("div");

        categoryElement.className =
            "menu-category";


        const heading =
            document.createElement("h3");

        heading.textContent =
            translations[language][
                category.translationKey
            ];

        categoryElement.appendChild(
            heading
        );


        categoryProducts.forEach((product) => {

            const item =
                document.createElement("div");

            item.className =
                "menu-item";


            const name =
                document.createElement("span");

            name.textContent =
                language === "fi"
                    ? product.name_fi
                    : product.name_en;


            const price =
                document.createElement("strong");

            price.textContent =
                `€${Number(product.price).toFixed(2)}`;


            item.appendChild(name);
            item.appendChild(price);

            categoryElement.appendChild(
                item
            );

        });


        menuGrid.appendChild(
            categoryElement
        );

    });

}


loadProductsFromSupabase();

/* =========================================================
   OFFERS
========================================================= */

let offers = [];
let offerItems = [];


/* =========================================================
   LOAD OFFERS
========================================================= */

async function loadOffersFromSupabase() {

    const offersArea =
        document.getElementById(
            "offersArea"
        );


    if (!offersArea) {
        return;
    }


    /*
        Load active offer groups.
    */

    const {
        data: offersData,
        error: offersError
    } = await supabaseClient
        .from("offers")
        .select(
            "id, title_fi, title_en, description_fi, description_en, starts_at, ends_at, active, sort_order"
        )
        .eq("active", true)
        .order(
            "sort_order",
            {
                ascending: true
            }
        );


    if (offersError) {

        console.error(
            "Could not load offers:",
            offersError
        );

        offersArea.hidden = true;

        return;
    }


    offers =
        offersData || [];


    /*
        No active offers.
    */

    if (offers.length === 0) {

        offerItems = [];

        offersArea.hidden = true;

        return;
    }


    /*
        Get IDs of active offers.
    */

    const offerIds =
        offers.map(
            offer => offer.id
        );


    /*
        Load items belonging to
        those offers.
    */

    const {
        data: itemsData,
        error: itemsError
    } = await supabaseClient
        .from("offer_items")
        .select(
            "id, offer_id, name_fi, name_en, price, active, sort_order"
        )
        .in(
            "offer_id",
            offerIds
        )
        .eq(
            "active",
            true
        )
        .order(
            "sort_order",
            {
                ascending: true
            }
        );


    if (itemsError) {

        console.error(
            "Could not load offer items:",
            itemsError
        );

        offersArea.hidden = true;

        return;
    }


    offerItems =
        itemsData || [];


    renderOffers(
        getInitialLanguage()
    );
}


/* =========================================================
   OFFER HELPERS
========================================================= */

function formatOfferTime(time) {

    if (!time) {
        return "";
    }


    return time.slice(
        0,
        5
    );
}


function formatOfferPrice(
    price,
    language
) {

    if (
        price === null ||
        price === undefined
    ) {
        return "";
    }


    return new Intl.NumberFormat(
        language === "fi"
            ? "fi-FI"
            : "en-GB",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    ).format(
        Number(price)
    ) + " €";
}


/* =========================================================
   RENDER OFFERS
========================================================= */

function renderOffers(language) {

    const offersArea =
        document.getElementById(
            "offersArea"
        );


    if (!offersArea) {
        return;
    }


    offersArea.replaceChildren();


    if (offers.length === 0) {

        offersArea.hidden = true;

        return;
    }


    offers.forEach((offer) => {

        const items =
            offerItems.filter(
                item =>
                    item.offer_id ===
                    offer.id
            );


        /*
            Don't show an empty offer.
        */

        if (items.length === 0) {
            return;
        }


        const card =
            document.createElement(
                "article"
            );

        card.className =
            "offer-card";


        /*
            TITLE + TIME
        */

        const title =
            document.createElement(
                "h3"
            );

        title.className =
            "offer-title";


        const offerTitle =
            language === "fi"
                ? offer.title_fi
                : offer.title_en;


        const startTime =
            formatOfferTime(
                offer.starts_at
            );

        const endTime =
            formatOfferTime(
                offer.ends_at
            );


        if (
            startTime &&
            endTime
        ) {

            title.textContent =
                `${offerTitle} · ${startTime}–${endTime}`;

        } else {

            title.textContent =
                offerTitle;
        }


        card.appendChild(
            title
        );


        /*
            OPTIONAL DESCRIPTION
        */

        const descriptionText =
            language === "fi"
                ? offer.description_fi
                : offer.description_en;


        if (descriptionText) {

            const description =
                document.createElement(
                    "p"
                );

            description.className =
                "offer-description";

            description.textContent =
                descriptionText;

            card.appendChild(
                description
            );
        }


        /*
            OFFER ITEMS
        */

        const itemsContainer =
            document.createElement(
                "div"
            );

        itemsContainer.className =
            "offer-items";


        items.forEach((item) => {

            const row =
                document.createElement(
                    "div"
                );

            row.className =
                "offer-item";


            const name =
                document.createElement(
                    "span"
                );

            name.textContent =
                language === "fi"
                    ? item.name_fi
                    : item.name_en;


            const price =
                document.createElement(
                    "strong"
                );

            price.textContent =
                formatOfferPrice(
                    item.price,
                    language
                );


            row.appendChild(
                name
            );

            row.appendChild(
                price
            );


            itemsContainer.appendChild(
                row
            );
        });


        card.appendChild(
            itemsContainer
        );


        offersArea.appendChild(
            card
        );

    });


    /*
        Only show the area if at least
        one actual offer card exists.
    */

    offersArea.hidden =
        offersArea.children.length === 0;
}


loadOffersFromSupabase();

/* =========================================================
   TRANSLATIONS
========================================================= */

/* =========================================================
   TRANSLATIONS
========================================================= */

const translations = {

    /* =========================
       ENGLISH
    ========================= */

    en: {

        /* NAVIGATION */

        "nav.home": "Home",
        "nav.rooms": "Rooms",
        "nav.food": "Food & Drinks",
        "nav.club": "Campaigns",
        "club.eyebrow": "SiNG BOX Club",
        "club.title": "Campaigns &amp; Club<span>.</span>",
        "club.intro": "Your favourite karaoke spot, right in your pocket. Discover Club: a digital stamp card, offers and news in one app.",
        "club.pass.title": "Digital stamp card",
        "club.pass.text": "Collect stamps for karaoke hours once the loyalty programme launches and follow your progress in Club.",
        "club.offers.title": "Campaigns &amp; offers",
        "club.offers.text": "Find SiNG BOX campaigns, special offers and upcoming member benefits.",
        "club.news.title": "News &amp; events",
        "club.news.text": "Stay up to date with events, new products and the latest from SiNG BOX.",
        "club.open": "Explore Club",
        "club.status": "Preview available now. Customer registration and real loyalty benefits will open later.",
        "club.iphone.caption": "iPhone · Home",
        "club.android.caption": "Android · Stamp card",
        "club.preview": "App illustrations with example content. No active benefits.",
        "club.install.title": "Install SiNG BOX Club",
        "club.install.intro": "Add Club directly from your phone’s browser. No App Store or Google Play download needed.",
        "club.ios.1": "Open SiNG BOX Club in Safari.",
        "club.ios.2": "Tap the Share button and choose Add to Home Screen.",
        "club.ios.3": "If shown, enable Open as Web App, then tap Add.",
        "club.android.1": "Open SiNG BOX Club in Chrome.",
        "club.android.2": "Tap the three-dot menu and select Install and create shortcut, Add to Home screen or Install app.",
        "club.android.3": "Confirm Install. Club appears on your home screen.",
        "club.install.button": "Open Club on your phone",
        "club.install.note": "Installation is possible during the preview. Membership and real rewards are not available yet.",
        "nav.about": "About Us",
        "nav.contact": "Contact",


        /* COMMON */

        "common.bookNow": "Book now",
        "common.bookRoom": "Book a room",
        "common.finland": "Finland",


        /* HERO */

        "hero.eyebrow":
            "Premium Korean Karaoke in Finland",

        "hero.title":
            "A little Seoul<br>in your day.",

        "hero.tags":
            "Karaoke · Food · Drinks · Friends",

        "hero.scroll":
            "Scroll",


        /* ROOM LIST */

        "roomList.eyebrow":
            "Choose your space",

        "roomList.title":
            "Our rooms",

        "roomList.text":
            "Four private rooms. Four different atmospheres.",


        /* ROOM DETAILS */

        "room.fourGuests":
            "Up to 4 guests",

        "room.sixGuests":
            "Up to 7 guests",

        "room.from":
            "From",


        /* PRICING */

        "pricing.eyebrow":
            "Karaoke pricing",

        "pricing.title":
            "Choose your<br>time.",

        "pricing.intro":
            "Room prices are per hour.",

        "pricing.scroll":
            "← Swipe to see all rooms →",

        "pricing.time":
            "Time",

        "pricing.fourPeople":
            "Up to 4 guests",

        "pricing.sixPeople":
            "Up to 7 guests",

        "pricing.monThu":
            "Mon–Thu",

        "pricing.friSat":
            "Fri–Sat",

        "pricing.sun":
            "Sun",


        "pricing.private":
            "Private events: ask us for availability and pricing.",

       // GOOD TO KNOW
"info.eyebrow": "Good to know",
"info.title": "Your night.<br>Your way.",

"info.songs.label": "Songs",
"info.songs.title": "Songs for every mood.",
"info.songs.text": "Our karaoke selection runs through Singa and offers songs across different genres, decades and languages.",
"info.songs.link": "Browse Singa's song catalogue →",

"info.food.label": "Food & Drinks",
"info.food.title": "Order during the night.",
"info.food.text": "Food and drinks are just a few taps away. Order from the tablet in your room, and we'll bring everything directly to you.",

"info.room.label": "Private room",
"info.room.title": "Your people. Your space.",
"info.room.text": "Every karaoke room is private, so the space is exclusively yours for the duration of your booking.",

"info.karaoke.label": "Karaoke",
"info.karaoke.title": "An hour or the whole night.",
"info.karaoke.text": "Book a room for the time that suits you and enjoy the night at your own pace.",
       

        /* FOOD */

        "food.eyebrow":
            "Food & Drinks",

        "food.title":
            "Good food.<br>Better company.",

        "food.text":
            "Korean flavours, creative drinks and the perfect karaoke vibe.",

        "food.cta":
            "View menu",


        /* MENU */

        "menu.eyebrow":
            "Something for the table",

        "menu.title":
            "Menu",

        "menu.text":
            "Food, drinks and something sweet for your karaoke night.",

        "menu.snacks":
            "Snacks",

        "menu.sweets":
            "Sweets",

        "menu.combos":
            "Combos",

        "menu.soft":
            "Non-alcoholic",

        "menu.alcohol":
            "Alcohol",

        "menu.hot":
            "Hot drinks",


        /* FOOD ITEMS */

        "menu.yakitori":
            "Yakitori – Japanese chicken skewers",

        "menu.karaage":
            "Karaage – Japanese fried chicken",

        "menu.pizza":
            "Pizza slice",

        "menu.kimbap":
            "Kimbap – Korean seaweed rolls",

        "menu.springrolls":
            "Vietnamese spring rolls",

        "menu.fries":
            "French fries",

        "menu.vegetables":
            "Vegetable sticks – carrot, cucumber & cauliflower",

        "menu.dips":
            "Mayo dips, incl. gochujang",

        "menu.popcorn":
            "Popcorn 0.5 l",

        "menu.nachos":
            "Nachos + salsa",


        /* SWEETS */

        "menu.koreanIceCream":
            "Korean marshmallow stick ice cream",

        "menu.iceCream":
            "Ice cream portions",

        "menu.blueberryPie":
            "Blueberry pie + vanilla sauce",

        "menu.caramelCake":
            "Caramel cake",

        "menu.sacherCake":
            "Sacher cake",


        /* COMBOS */

        "menu.sodaSnack":
            "Soda drink + snack",

        "menu.shotTray":
            "Shot tray (6 shots)",


        /* DRINKS */

        "menu.jaffa":
            "Jaffa Orange Sugar Free 0.5 l",

        "menu.salmiakkiShot":
            "Salmiakki shot 4 cl",

        "menu.coffee":
            "Coffee",


        /* ABOUT US */

        "about.eyebrow":
            "A little Seoul in Finland",

        "about.title":
            "Korean noraebang.<br>Your way.",

        "about.text":
            "SiNG BOX brings the Korean private-room karaoke experience to Finland – music, food, drinks, and your own space to enjoy the evening together.",

/* CONTACT */

"contact.eyebrow":
    "Contact",

"contact.title":
    "Get in<br>touch.",

"contact.text":
    "Questions about bookings, private events or something else? Get in touch.",

"contact.email":
    "Email",

"contact.phone":
    "Phone",

"contact.hours":
    "Opening hours",
       
       
        /* FINAL CTA */

        "cta.eyebrow":
            "It's more than karaoke",

        "cta.title":
            "Ready to sing?",

        "cta.button":
            "Book your room"
    },


    /* =========================
       FINNISH
    ========================= */

    fi: {

        /* NAVIGATION */

        "nav.home": "Etusivu",
        "nav.rooms": "Huoneet",
        "nav.food": "Ruoka & juomat",
        "nav.club": "Kampanjat",
        "club.eyebrow": "SiNG BOX Club",
        "club.title": "Kampanjat &amp; Club<span>.</span>",
        "club.intro": "Lempikaraokepaikkasi kulkee mukana. Tutustu Clubiin, josta löydät digitaalisen leimapassin, tarjoukset ja uutiset.",
        "club.pass.title": "Digitaalinen leimapassi",
        "club.pass.text": "Kerää leimoja karaoketunneista, kun kanta-asiakasohjelma avataan, ja seuraa kertymääsi Clubissa.",
        "club.offers.title": "Kampanjat ja tarjoukset",
        "club.offers.text": "Löydä SiNG BOXin ajankohtaiset kampanjat, tarjoukset ja tulevat jäsenedut.",
        "club.news.title": "Uutiset ja tapahtumat",
        "club.news.text": "Pysy ajan tasalla tapahtumista, uutuuksista ja SiNG BOXin kuulumisista.",
        "club.open": "Tutustu Clubiin",
        "club.status": "Ennakkoversio on jo tutustuttavissa. Asiakasrekisteröityminen ja oikeat kanta-asiakasedut avataan myöhemmin.",
        "club.iphone.caption": "iPhone · Etusivu",
        "club.android.caption": "Android · Leimapassi",
        "club.preview": "Havainnekuvat sovelluksesta ja esimerkkisisällöistä. Ei voimassa olevia etuja.",
        "club.install.title": "Asenna SiNG BOX Club",
        "club.install.intro": "Lisää Club suoraan puhelimesi selaimesta. Et tarvitse App Storea tai Google Playta.",
        "club.ios.1": "Avaa SiNG BOX Club Safarilla.",
        "club.ios.2": "Paina Jaa-painiketta ja valitse Lisää Koti-valikkoon.",
        "club.ios.3": "Jos valinta näkyy, laita Avaa verkkoappina päälle ja paina Lisää.",
        "club.android.1": "Avaa SiNG BOX Club Chromella.",
        "club.android.2": "Paina kolmea pistettä ja valitse Asenna ja luo pikakuvake, Lisää aloitusnäyttöön tai Asenna sovellus.",
        "club.android.3": "Vahvista Asenna. Club ilmestyy aloitusnäyttöösi.",
        "club.install.button": "Avaa Club puhelimellasi",
        "club.install.note": "Sovelluksen voi asentaa ennakkoversiosta. Jäsenyys ja oikeat edut eivät ole vielä käytössä.",
        "nav.about": "Meistä",
        "nav.contact": "Yhteystiedot",


        /* COMMON */

        "common.bookNow": "Varaa nyt",
        "common.bookRoom": "Varaa huone",
        "common.finland": "Suomi",


        /* HERO */

        "hero.eyebrow":
            "Premium korealainen karaoke Suomessa",

        "hero.title":
            "Pala Soulia<br>päivääsi.",

        "hero.tags":
            "Karaoke · Ruoka · Juomat · Ystävät",

        "hero.scroll":
            "Selaa",


        /* ROOM LIST */

        "roomList.eyebrow":
            "Valitse oma tilasi",

        "roomList.title":
            "Huoneemme",

        "roomList.text":
            "Neljä yksityistä huonetta. Neljä erilaista tunnelmaa.",


        /* ROOM DETAILS */

        "room.fourGuests":
            "Enintään 4 henkilöä",

        "room.sixGuests":
            "Enintään 7 henkilöä",

        "room.from":
            "Alkaen",


        /* PRICING */

        "pricing.eyebrow":
            "Karaokehuoneiden hinnasto",

        "pricing.title":
            "Valitse<br>aikasi.",

        "pricing.intro":
            "Hinnat ovat huonekohtaisia tuntihintoja.",

        "pricing.scroll":
            "← Pyyhkäise nähdäksesi kaikki huoneet →",

        "pricing.time":
            "Aika",

        "pricing.fourPeople":
            "Enintään 4 henkilöä",

        "pricing.sixPeople":
            "Enintään 7 henkilöä",

        "pricing.monThu":
            "Ma–To",

        "pricing.friSat":
            "Pe–La",

        "pricing.sun":
            "Su",

        "pricing.private":
            "Yksityistilaisuudet: kysy saatavuutta ja hintaa.",

       // HYVÄ TIETÄÄ
"info.eyebrow": "Hyvä tietää",
"info.title": "Teidän ilta.<br>Teidän tavalla.",

"info.songs.label": "Biisit",
"info.songs.title": "Biisejä jokaiseen fiilikseen.",
"info.songs.text": "Karaokevalikoimamme toimii Singan kautta ja tarjoaa kappaleita eri genreistä, vuosikymmeniltä ja kielillä.",
"info.songs.link": "Selaa Singan kappalevalikoimaa →",

"info.food.label": "Ruoka & juomat",
"info.food.title": "Tilaa kesken illan.",
"info.food.text": "Ruoat ja juomat ovat vain muutaman painalluksen päässä. Tilaa huoneen tabletilta, niin me tuomme tilauksesi suoraan huoneeseen.",

"info.room.label": "Oma huone",
"info.room.title": "Teidän porukka. Teidän tila.",
"info.room.text": "Jokainen karaokehuone on yksityinen, joten tila on varauksen ajan vain teidän seurueenne käytössä.",

"info.karaoke.label": "Karaoke",
"info.karaoke.title": "Tunti tai koko ilta.",
"info.karaoke.text": "Varaa huone sopivaksi ajaksi ja jatka iltaa oman porukan tahdissa.",
       

        /* FOOD */

        "food.eyebrow":
            "Ruoka & juomat",

        "food.title":
            "Hyvää ruokaa.<br>Parempaa seuraa.",

        "food.text":
            "Korealaisia makuja, juomia ja täydellinen karaoketunnelma.",

        "food.cta":
            "Katso menu",


        /* MENU */

        "menu.eyebrow":
            "Jotain pöytään",

        "menu.title":
            "Menu",

        "menu.text":
            "Ruokaa, juomia ja jotain makeaa karaokeiltaan.",

        "menu.snacks":
            "Naposteltavat",

        "menu.sweets":
            "Makeat",

        "menu.combos":
            "Combot",

        "menu.soft":
            "Alkoholittomat",

        "menu.alcohol":
            "Alkoholijuomat",

        "menu.hot":
            "Kuumat juomat",


        /* FOOD ITEMS */

        "menu.yakitori":
            "Yakitori – japanilaiset kanavartaat",

        "menu.karaage":
            "Karaage – japanilainen friteerattu kana",

        "menu.pizza":
            "Pizzapala",

        "menu.kimbap":
            "Kimbap – korealaiset merilevärullat",

        "menu.springrolls":
            "Vietnamilaiset rullat",

        "menu.fries":
            "Ranskalaiset",

        "menu.vegetables":
            "Kasvistikkuja – porkkana, kurkku & kukkakaali",

        "menu.dips":
            "Majodippejä, mm. gochujang",

        "menu.popcorn":
            "Popcorn 0,5 l",

        "menu.nachos":
            "Nachot + salsa",


        /* SWEETS */

        "menu.koreanIceCream":
            "Korealainen vaahtokarkkitikkujäätelö",

        "menu.iceCream":
            "Jäätelöannoksia",

        "menu.blueberryPie":
            "Mustikkapiirakka + vaniljakastike",

        "menu.caramelCake":
            "Kinuskikakku",

        "menu.sacherCake":
            "Sacherkakku",


        /* COMBOS */

        "menu.sodaSnack":
            "Virvoitusjuoma + snack",

        "menu.shotTray":
            "Shottilauta (6 shottia)",


        /* DRINKS */

        "menu.jaffa":
            "Jaffa appelsiini sokeriton 0,5 l",

        "menu.salmiakkiShot":
            "Salmiakkishotti 4 cl",

        "menu.coffee":
            "Kahvi",


        /* ABOUT US */

        "about.eyebrow":
            "Pala Soulia Suomessa",

        "about.title":
            "Korealainen noraebang.<br>Teidän tavallanne.",

        "about.text":
            "SiNG BOX tuo korealaiset yksityiset karaokehuoneet Suomeen – musiikkia, ruokaa, juomia ja oma tila yhteiseen illanviettoon.",

       /* CONTACT */

"contact.eyebrow":
    "Yhteystiedot",

"contact.title":
    "Ota<br>yhteyttä.",

"contact.text":
    "Kysyttävää varauksesta, yksityistilaisuudesta tai jostain muusta? Ota yhteyttä.",

"contact.email":
    "Sähköposti",

"contact.phone":
    "Puhelin",

"contact.hours":
    "Aukioloajat",
       

        /* FINAL CTA */

        "cta.eyebrow":
            "Enemmän kuin karaokea",

        "cta.title":
            "Valmiina laulamaan?",

        "cta.button":
            "Varaa huone"
    }
};



/* =========================================================
   LANGUAGE SYSTEM
========================================================= */

const languageButtons =
    document.querySelectorAll(".lang-btn");

const translatableElements =
    document.querySelectorAll("[data-i18n]");


/*
    Some translations contain <br>.
    For that reason innerHTML is used here intentionally.
*/

function setLanguage(language) {

    const selectedTranslations =
        translations[language];

    if (!selectedTranslations) {
        return;
    }


    /* Translate every data-i18n element */

    translatableElements.forEach((element) => {

        const key =
            element.getAttribute("data-i18n");

        const translatedText =
            selectedTranslations[key];

        if (translatedText !== undefined) {
            element.innerHTML = translatedText;
        }

    });


    /* Update language buttons */

    languageButtons.forEach((button) => {

        const buttonLanguage =
            button.getAttribute("data-lang");

        const isActive =
            buttonLanguage === language;

        button.classList.toggle(
            "active",
            isActive
        );

        button.setAttribute(
            "aria-pressed",
            isActive ? "true" : "false"
        );

    });


    /* Update HTML language */

    document.documentElement.lang =
        language;


    /* Save selected language */

    try {

        localStorage.setItem(
            "singbox-language",
            language
        );

    } catch (error) {

        /*
            Site still works if browser
            blocks localStorage.
        */

    }

       /* Update Supabase menu */

    if (products.length > 0) {
        renderMenu(language);
    }

}



/* =========================================================
   LANGUAGE BUTTON EVENTS
========================================================= */

languageButtons.forEach((button) => {

    button.addEventListener(
        "click",
        () => {

            const language =
                button.getAttribute("data-lang");

            setLanguage(language);
                       renderOffers(language);

        }
    );

});



/* =========================================================
   INITIAL LANGUAGE
========================================================= */

function getInitialLanguage() {

    /*
        1. Previously selected language
    */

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

        /*
            Continue to browser language.
        */

    }


    /*
        2. Browser language
    */

    const browserLanguage =
        (
            navigator.language ||
            navigator.userLanguage ||
            ""
        ).toLowerCase();

    if (
        browserLanguage.startsWith("fi")
    ) {
        return "fi";
    }


    /*
        3. English fallback
    */

    return "en";
}


setLanguage(
    getInitialLanguage()
);

/* =========================================================
   SATURDAY BRUNCH TEASER
========================================================= */

const SITE_SUPABASE_URL =
    "https://tikatiahzawstvrdqfix.supabase.co";

const SITE_SUPABASE_KEY =
    "sb_publishable_ZfYe1fy7Dxu59HfTLSQ7Cw_EK0xGl34";

const siteSupabaseClient =
    supabase.createClient(
        SITE_SUPABASE_URL,
        SITE_SUPABASE_KEY
    );


/* =========================================================
   ACTIVE ROOMS ON HOME PAGE
========================================================= */

async function updateActiveRoomsOnHomePage() {

    const grid =
        document.querySelector("#rooms .room-grid");

    const pricingTable =
        document.querySelector("#pricing .pricing-table");

    if (!grid || !pricingTable) {
        return;
    }

    const cards =
        [...grid.querySelectorAll(".room-card")];

    const headers =
        [...pricingTable.querySelectorAll("thead th")]
            .slice(1);

    const rows =
        [...pricingTable.querySelectorAll("tbody tr")];

    function showPriceColumn(index, visible) {

        headers[index].style.display =
            visible ? "" : "none";

        rows.forEach(row => {

            const cell =
                row.querySelectorAll("td")[index];

            if (cell) {
                cell.style.display =
                    visible ? "" : "none";
            }
        });
    }

    // Piilotetaan huoneet, kunnes Supabase vastaa.

    cards.forEach(card => {
        card.style.display = "none";
    });

    headers.forEach((header, index) => {
        showPriceColumn(index, false);
    });


    const { data, error } =
        await siteSupabaseClient
            .from("rooms")
            .select(
                "id, name, capacity, image_path, display_order, weekday_price, weekend_price"
            )
            .eq("is_active", true)
            .order("display_order", {
                ascending: true
            })
            .order("id", {
                ascending: true
            });

    if (error) {

        console.error(
            "Could not load active rooms:",
            error
        );

        grid.insertAdjacentText(
            "afterbegin",
            "Huonetietoja ei voitu ladata."
        );

        return;
    }

    const activeNames = new Set(
        (data || []).map(room =>
            room.name.trim().toLowerCase()
        )
    );



/* CREATE ROOM CARDS FROM SUPABASE */


const activeRooms = data || [];

/* LOAD ROOM PRICING RULES */

const activeRoomIds =
    activeRooms.map(room => room.id);

let roomPricingRules = [];

if (activeRoomIds.length > 0) {

    const {
        data: pricingData,
        error: pricingError
    } =
        await siteSupabaseClient
            .from("pricing_rules")
            .select(
                "room_id, day_group, start_time, end_time, price"
            )
            .in("room_id", activeRoomIds)
            .order("room_id", {
                ascending: true
            })
            .order("start_time", {
                ascending: true
            });

    if (pricingError) {

        console.error(
            "Could not load room pricing:",
            pricingError
        );

    } else {

        roomPricingRules = pricingData || [];

    }
}

const visibleCount = activeRooms.length;


grid.replaceChildren();

activeRooms.forEach((room, index) => {

    const card = document.createElement("article");

    card.className = "room-card reveal-item revealed";

    card.innerHTML = `
        <div class="room-image">
            <img loading="lazy">
        </div>

        <div class="room-info">
            <span class="room-number"></span>
            <h3></h3>

            <div class="room-meta">
                <span class="room-capacity"></span>

                <span class="room-price">
                    <span class="room-from-label"></span>
                    <strong></strong>
                </span>
            </div>
        </div>
    `;

    const image = card.querySelector("img");

    if (room.image_path) {
        image.src = room.image_path;
        image.alt = `${room.name} karaoke room`;
    } else {
        image.remove();
    }

    card.querySelector(".room-number").textContent =
        String(index + 1).padStart(2, "0");

    card.querySelector("h3").textContent =
        room.name;

    card.querySelector(".room-capacity").dataset.capacity =
        room.capacity;

    const prices = [
        room.weekday_price,
        room.weekend_price
    ]
        .map(Number)
        .filter(price =>
            Number.isFinite(price) && price > 0
        );

    card.querySelector(".room-price strong").textContent =
        prices.length > 0
            ? `${Math.min(...prices).toLocaleString("fi-FI")} €/h`
            : "Hinta puuttuu";

    grid.appendChild(card);
});

/* ROOM CARD LANGUAGE */

function updateRoomCardLanguage() {

    const language =
        document.documentElement.lang === "fi"
            ? "fi"
            : "en";

    grid.querySelectorAll(".room-card").forEach(card => {

        const capacity =
            Number(
                card.querySelector(".room-capacity")
                    .dataset.capacity
            );

        card.querySelector(".room-capacity").textContent =
            language === "fi"
                ? `Enintään ${capacity} henkilöä`
                : `Up to ${capacity} guests`;

        card.querySelector(".room-from-label").textContent =
            language === "fi"
                ? "Alkaen"
                : "From";
    });
}

updateRoomCardLanguage();

languageButtons.forEach(button => {
    button.addEventListener(
        "click",
        updateRoomCardLanguage
    );
});



/* =========================================================
   DYNAMIC ROOM PRICING TABLE
========================================================= */

const pricingHead =
    pricingTable.querySelector("thead");

const pricingBody =
    pricingTable.querySelector("tbody");

const pricingDays = [
    { key: "mon_thu", fi: "Ma–To", en: "Mon–Thu" },
    { key: "fri", fi: "Pe", en: "Fri" },
    { key: "sat", fi: "La", en: "Sat" },
    { key: "sun", fi: "Su", en: "Sun" }
];

function pricingMinutes(value) {

    const parts =
        String(value || "").split(":").map(Number);

    if (
        parts.length < 2 ||
        !Number.isFinite(parts[0]) ||
        !Number.isFinite(parts[1])
    ) {
        return NaN;
    }

    return parts[0] * 60 + parts[1];
}

function pricingClock(minutes) {

    const value = minutes % 1440;

    return (
        String(Math.floor(value / 60)).padStart(2, "0") +
        ":" +
        String(value % 60).padStart(2, "0")
    );
}

function renderRoomPricingTable() {

    if (!pricingHead || !pricingBody) {
        return;
    }

    const language =
        document.documentElement.lang === "fi"
            ? "fi"
            : "en";

    const headerRow =
        document.createElement("tr");

    const timeHeader =
        document.createElement("th");

    timeHeader.textContent =
        language === "fi" ? "Aika" : "Time";

    headerRow.appendChild(timeHeader);

    activeRooms.forEach(room => {

        const th = document.createElement("th");

        th.textContent = room.name;

        const capacity = document.createElement("small");

        capacity.textContent =
            language === "fi"
                ? `Enintään ${room.capacity} henkilöä`
                : `Up to ${room.capacity} guests`;

        th.appendChild(capacity);
        headerRow.appendChild(th);
    });

    pricingHead.replaceChildren(headerRow);
    pricingBody.replaceChildren();

    let rowCount = 0;

    pricingDays.forEach(day => {

        const dayRules =
            roomPricingRules
                .filter(rule =>
                    rule.day_group === day.key
                )
                .map(rule => {

                    const start =
                        pricingMinutes(rule.start_time);

                    let end =
                        pricingMinutes(rule.end_time);

                    if (!Number.isFinite(start) ||
                        !Number.isFinite(end)) {
                        return null;
                    }

                    if (end <= start) {
                        end += 1440;
                    }

                    return { ...rule, start, end };
                })
                .filter(Boolean);

        const boundaries =
            [...new Set(
                dayRules.flatMap(rule => [
                    rule.start,
                    rule.end
                ])
            )].sort((a, b) => a - b);

        for (let i = 0; i < boundaries.length - 1; i++) {

            const start = boundaries[i];
            const end = boundaries[i + 1];

            const matchingRules =
                dayRules.filter(rule =>
                    rule.start <= start &&
                    rule.end >= end
                );

            if (matchingRules.length === 0) {
                continue;
            }

            const tr = document.createElement("tr");

            if (rowCount % 2 === 1) {
                tr.className = "pricing-highlight";
            }

            const label = document.createElement("th");

            const dayName = document.createElement("span");
            dayName.textContent = day[language];

            const hours = document.createElement("small");

            hours.textContent =
                `${pricingClock(start)}–${pricingClock(end)}`;

            label.append(dayName, hours);
            tr.appendChild(label);

            activeRooms.forEach(room => {

                const rule = matchingRules.find(
                    item =>
                        Number(item.room_id) ===
                        Number(room.id)
                );

                const td = document.createElement("td");

                const price =
                    rule && rule.price != null
                        ? Number(rule.price)
                        : NaN;

                td.textContent =
                    Number.isFinite(price) && price > 0
                        ? `${price.toLocaleString("fi-FI")} €/h`
                        : "—";

                tr.appendChild(td);
            });

            pricingBody.appendChild(tr);
            rowCount++;
        }
    });

    if (rowCount === 0) {

        const tr = document.createElement("tr");
        const td = document.createElement("td");

        td.colSpan = activeRooms.length + 1;

        td.textContent =
            language === "fi"
                ? "Hinnastoa ei ole saatavilla."
                : "Pricing is currently unavailable.";

        tr.appendChild(td);
        pricingBody.appendChild(tr);
    }
}

renderRoomPricingTable();

languageButtons.forEach(button => {
    button.addEventListener(
        "click",
        renderRoomPricingTable
    );
});


    // Päivitetään huoneiden lukumäärä molemmille kielille.

    translations.fi["roomList.text"] =
        `${visibleCount} yksityistä karaokehuonetta. ` +
        "Jokaisessa oma tunnelmansa.";

    translations.en["roomList.text"] =
        `${visibleCount} private karaoke rooms. ` +
        "Each with its own atmosphere.";

    const description =
        document.querySelector(
            '#rooms [data-i18n="roomList.text"]'
        );

    if (description) {

        const language =
            document.documentElement.lang === "fi"
                ? "fi"
                : "en";

        description.textContent =
            translations[language]["roomList.text"];
    }
}

updateActiveRoomsOnHomePage();


let activeBrunchOffer = null;


function shortTime(time) {

    if (!time) {
        return "";
    }

    return time.slice(0, 5);
}


function renderBrunchTeaser() {

    const teaser =
        document.getElementById(
            "foodBrunchTeaser"
        );

    const title =
        document.getElementById(
            "foodBrunchTitle"
        );

    const time =
        document.getElementById(
            "foodBrunchTime"
        );


    if (
        !teaser ||
        !title ||
        !time
    ) {
        return;
    }


    if (!activeBrunchOffer) {

        teaser.hidden = true;
        return;
    }


    const language =
        document.documentElement.lang === "en"
            ? "en"
            : "fi";


    title.textContent =
        language === "fi"
            ? (
                activeBrunchOffer.title_fi ||
                "Lauantain brunssi"
            )
            : (
                activeBrunchOffer.title_en ||
                "Saturday Brunch"
            );


    const start =
        shortTime(
            activeBrunchOffer.starts_at
        );

    const end =
        shortTime(
            activeBrunchOffer.ends_at
        );


    time.textContent =
        start && end
            ? `${start}–${end}`
            : "";


    teaser.hidden = false;
}


async function loadBrunchTeaser() {

    const {
        data,
        error
    } =
        await siteSupabaseClient
            .from("offers")
            .select(
                "id, title_fi, title_en, starts_at, ends_at, active"
            )
            .eq(
                "active",
                true
            );


    if (error) {

        console.error(
            "Could not load brunch teaser:",
            error
        );

        return;
    }


    activeBrunchOffer =
        (data || []).find(
            (offer) => {

                const title =
                    `${offer.title_fi || ""} ${offer.title_en || ""}`
                        .toLowerCase();

                return (
                    title.includes("brunssi") ||
                    title.includes("brunch")
                );

            }
        ) || null;


    renderBrunchTeaser();
}


languageButtons.forEach(
    (button) => {

        button.addEventListener(
            "click",
            renderBrunchTeaser
        );

    }
);


loadBrunchTeaser();


/* =========================================================
   MOBILE MENU
========================================================= */

const header =
    document.querySelector(".site-header");

const menuToggle =
    document.querySelector(".menu-toggle");

const mainNav =
    document.querySelector(".main-nav");


function closeMenu() {

    if (!header || !menuToggle) {
        return;
    }

    header.classList.remove(
        "menu-open"
    );

    menuToggle.setAttribute(
        "aria-expanded",
        "false"
    );

}


function openMenu() {

    if (!header || !menuToggle) {
        return;
    }

    header.classList.add(
        "menu-open"
    );

    menuToggle.setAttribute(
        "aria-expanded",
        "true"
    );

}


if (menuToggle && header) {

    menuToggle.addEventListener(
        "click",
        () => {

            const menuIsOpen =
                header.classList.contains(
                    "menu-open"
                );

            if (menuIsOpen) {
                closeMenu();
            } else {
                openMenu();
            }

        }
    );

}



/* =========================================================
   CLOSE MOBILE MENU AFTER NAVIGATION
========================================================= */

if (mainNav) {

    mainNav
        .querySelectorAll("a")
        .forEach((link) => {

            link.addEventListener(
                "click",
                closeMenu
            );

        });

}



/* =========================================================
   CLOSE MENU WITH ESCAPE
========================================================= */

document.addEventListener(
    "keydown",
    (event) => {

        if (event.key === "Escape") {
            closeMenu();
        }

    }
);



/* =========================================================
   CLOSE MENU WHEN CLICKING OUTSIDE
========================================================= */

document.addEventListener(
    "click",
    (event) => {

        if (
            !header ||
            !header.classList.contains(
                "menu-open"
            )
        ) {
            return;
        }

        if (
            header.contains(
                event.target
            )
        ) {
            return;
        }

        closeMenu();

    }
);



/* =========================================================
   SMOOTH INTERNAL LINKS
========================================================= */

document
    .querySelectorAll('a[href^="#"]')
    .forEach((link) => {

        link.addEventListener(
            "click",
            (event) => {

                const targetId =
                    link.getAttribute(
                        "href"
                    );

                if (
                    !targetId ||
                    targetId === "#"
                ) {
                    return;
                }

                const target =
                    document.querySelector(
                        targetId
                    );

                if (!target) {
                    return;
                }

                event.preventDefault();

                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

            }
        );

    });



/* =========================================================
   HEADER ON SCROLL
========================================================= */

function updateHeaderOnScroll() {

    if (!header) {
        return;
    }

    if (window.scrollY > 20) {

        header.classList.add(
            "scrolled"
        );

    } else {

        header.classList.remove(
            "scrolled"
        );

    }

}


window.addEventListener(
    "scroll",
    updateHeaderOnScroll,
    {
        passive: true
    }
);


updateHeaderOnScroll();



/* =========================================================
   ACTIVE NAVIGATION
========================================================= */

const navigationLinks =
    document.querySelectorAll(
        '.main-nav a[href^="#"]'
    );


const navigationSections = [

    {
        id: "home",
        nav: "#home"
    },

    {
        id: "rooms",
        nav: "#rooms"
    },

    {
        id: "pricing",
        nav: "#rooms"
    },

    {
        id: "food",
        nav: "#food"
    },

    {
        id: "menu",
        nav: "#food"
    },

    {
        id: "club",
        nav: "#club"
    },

    {
        id: "about",
        nav: "#about"
    },

    {
        id: "contact",
        nav: "#contact"
    }

];


function updateActiveNavigation() {

    const headerHeight =
        header
            ? header.offsetHeight
            : 0;


    const checkPoint =
        window.scrollY +
        headerHeight +
        120;


    let activeNav =
        "#home";


    navigationSections.forEach((item) => {

        const section =
            document.getElementById(
                item.id
            );


        if (!section) {
            return;
        }


        if (
            section.offsetTop <=
            checkPoint
        ) {
            activeNav = item.nav;
        }

    });


    navigationLinks.forEach((link) => {

        link.classList.remove(
            "active",
            "current"
        );

    });


    navigationLinks.forEach((link) => {

        if (
            link.getAttribute("href") ===
            activeNav
        ) {

            link.classList.add(
                "active"
            );

        }

    });

}


window.addEventListener(
    "scroll",
    updateActiveNavigation,
    {
        passive: true
    }
);


window.addEventListener(
    "resize",
    updateActiveNavigation
);


window.addEventListener(
    "load",
    updateActiveNavigation
);


updateActiveNavigation();



/* =========================================================
   REVEAL ANIMATIONS
========================================================= */

const revealElements =
    document.querySelectorAll(
        [
            ".room-selection-heading",
            ".room-card",
            ".pricing-heading",
            ".pricing-table-scroll",
            ".pricing-notes",
            ".info-heading",
            ".info-card",
            ".food-copy",
            ".menu-heading",
            ".menu-category",
            ".about-inner",
            ".cta-content"
        ].join(",")
    );


/*
    Add the base reveal class.
*/

revealElements.forEach((element) => {

    element.classList.add(
        "reveal-item"
    );

});


/*
    Stagger room cards.
*/

document
    .querySelectorAll(".room-card")
    .forEach((card, index) => {

        card.style.setProperty(
            "--reveal-delay",
            `${index * 110}ms`
        );

    });


/*
    Stagger Good to know cards.
*/

document
    .querySelectorAll(".info-card")
    .forEach((card, index) => {

        card.style.setProperty(
            "--reveal-delay",
            `${index * 100}ms`
        );

    });


/*
    Give menu categories a small stagger too.
*/

document
    .querySelectorAll(".menu-category")
    .forEach((category, index) => {

        category.style.setProperty(
            "--reveal-delay",
            `${(index % 3) * 90}ms`
        );

    });


/*
    Gold decorative lines.
*/

const revealLines =
    document.querySelectorAll(
        ".gold-line"
    );


revealLines.forEach((line) => {

    line.classList.add(
        "reveal-line"
    );

});


/*
    Reveal observer.
*/

if ("IntersectionObserver" in window) {

    const revealObserver =
        new IntersectionObserver(

            (entries, observer) => {

                entries.forEach((entry) => {

                    if (!entry.isIntersecting) {
                        return;
                    }

                    entry.target.classList.add(
                        "revealed"
                    );

                    observer.unobserve(
                        entry.target
                    );

                });

            },

            {
                threshold: 0.12,
                rootMargin:
                    "0px 0px -45px 0px"
            }

        );


    revealElements.forEach((element) => {

        revealObserver.observe(
            element
        );

    });


    revealLines.forEach((line) => {

        revealObserver.observe(
            line
        );

    });

} else {

    /*
        Fallback for old browsers.
    */

    revealElements.forEach((element) => {

        element.classList.add(
            "revealed"
        );

    });


    revealLines.forEach((line) => {

        line.classList.add(
            "revealed"
        );

    });

}


/* =========================================================
   WINDOW RESIZE
========================================================= */

window.addEventListener(
    "resize",
    () => {

        /*
            If user rotates phone or moves
            from mobile to desktop, don't
            leave mobile menu open.
        */

        if (
            window.innerWidth > 1180
        ) {
            closeMenu();
        }

    }
);

/* =========================================================
   OPENING HOURS
========================================================= */

let openingHoursData = [];
let openingExceptionsData = [];


function formatOpeningTime(value) {

    if (!value) {
        return "";
    }

    return value.slice(0, 5);
}


function getTodayDateString() {

    const now = new Date();

    const year =
        now.getFullYear();

    const month =
        String(now.getMonth() + 1)
            .padStart(2, "0");

    const day =
        String(now.getDate())
            .padStart(2, "0");

    return `${year}-${month}-${day}`;
}


function renderOpeningHours() {

    const container =
        document.getElementById(
            "openingHours"
        );

    if (!container) {
        return;
    }


    container.replaceChildren();


    const language =
        document.documentElement.lang === "fi"
            ? "fi"
            : "en";


    const dayNames =
        language === "fi"
            ? {
                1: "Ma",
                2: "Ti",
                3: "Ke",
                4: "To",
                5: "Pe",
                6: "La",
                0: "Su"
            }
            : {
                1: "Mon",
                2: "Tue",
                3: "Wed",
                4: "Thu",
                5: "Fri",
                6: "Sat",
                0: "Sun"
            };


    const orderedDays = [
        1,
        2,
        3,
        4,
        5,
        6,
        0
    ];


    orderedDays.forEach((weekday) => {

        const item =
            openingHoursData.find(
                (row) =>
                    row.weekday === weekday
            );

        if (!item) {
            return;
        }


        const line =
            document.createElement("div");

        line.className =
            "opening-hours-line";


        const day =
            document.createElement("span");

        day.className =
            "opening-hours-day";

        day.textContent =
            dayNames[weekday];


        const time =
            document.createElement("span");


        if (item.closed) {

            time.textContent =
                language === "fi"
                    ? "Suljettu"
                    : "Closed";

        } else {

            time.textContent =
                `${formatOpeningTime(item.opens_at)}–${formatOpeningTime(item.closes_at)}`;
        }


        line.appendChild(day);
        line.appendChild(time);

        container.appendChild(line);
    });

    /* =========================================================
       UPCOMING OPENING EXCEPTIONS
    ========================================================= */

    if (openingExceptionsData.length > 0) {

        const exceptions =
            document.createElement("div");

        exceptions.className =
            "opening-hours-exceptions";


        const heading =
            document.createElement("div");

        heading.className =
            "opening-hours-exceptions-title";

        heading.textContent =
            language === "fi"
                ? "Poikkeusaukioloajat"
                : "Special opening hours";

        exceptions.appendChild(heading);


        openingExceptionsData.forEach(
            (exception) => {

                const row =
                    document.createElement("div");

                row.className =
                    "opening-hours-exception-row";


                const date =
                    document.createElement("span");

                date.className =
                    "opening-hours-exception-date";


                const dateObject =
                    new Date(
                        `${exception.exception_date}T12:00:00`
                    );


                date.textContent =
                    new Intl.DateTimeFormat(
                        language === "fi"
                            ? "fi-FI"
                            : "en-GB",
                        {
                            day: "numeric",
                            month: "numeric"
                        }
                    ).format(dateObject);


                const text =
                    document.createElement("span");

                text.className =
                    "opening-hours-exception-text";


                const customMessage =
                    language === "fi"
                        ? exception.message_fi
                        : exception.message_en;


                if (customMessage) {

                    text.textContent =
                        customMessage;

                } else if (
                    exception.exception_type === "closed"
                ) {

                    text.textContent =
                        language === "fi"
                            ? "Suljettu"
                            : "Closed";

                } else if (
                    exception.exception_type === "private_event"
                ) {

                    text.textContent =
                        language === "fi"
                            ? "Suljettu yksityistilaisuuden vuoksi"
                            : "Closed for a private event";

                } else if (
                    exception.exception_type === "custom_hours"
                ) {

                    text.textContent =
                        `${formatOpeningTime(exception.opens_at)}–${formatOpeningTime(exception.closes_at)}`;
                }


                row.appendChild(date);
                row.appendChild(text);

                exceptions.appendChild(row);
            }
        );


        container.appendChild(exceptions);
    }

}


async function loadOpeningHours() {

    const {
        data: hours,
        error: hoursError
    } = await supabaseClient
        .from("opening_hours")
        .select(
            "weekday, opens_at, closes_at, closes_next_day, closed"
        );


    if (hoursError) {

        console.error(
            "Could not load opening hours:",
            hoursError
        );

        return;
    }


    openingHoursData =
        hours || [];


   const {
    data: exceptions,
    error: exceptionError
} = await supabaseClient
    .from("opening_exceptions")
    .select(
        "exception_date, exception_type, opens_at, closes_at, closes_next_day, message_fi, message_en"
    )
    .gte(
        "exception_date",
        getTodayDateString()
    )
    .order(
        "exception_date",
        {
            ascending: true
        }
    )
    .limit(8);


    if (exceptionError) {

        console.error(
            "Could not load opening exception:",
            exceptionError
        );

    }


    openingExceptionsData =
    exceptions || [];


    renderOpeningHours();
}


loadOpeningHours();

/* =========================================================
   UPDATE OPENING HOURS WHEN LANGUAGE CHANGES
========================================================= */

const openingHoursLanguageObserver =
    new MutationObserver(() => {

        if (openingHoursData.length > 0) {
            renderOpeningHours();
        }

    });


openingHoursLanguageObserver.observe(
    document.documentElement,
    {
        attributes: true,
        attributeFilter: ["lang"]
    }
);
