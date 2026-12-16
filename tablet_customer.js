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
   CUSTOMER TABLET — DEVICE PAIRING
========================================================= */

const CUSTOMER_DEVICE_STORAGE_KEY =
    "singbox-customer-device-uuid";


function getCustomerDeviceUuid() {

    return localStorage.getItem(
        CUSTOMER_DEVICE_STORAGE_KEY
    );
}


function showCustomerPairingScreen() {

    const screen =
        document.getElementById(
            "customerPairingScreen"
        );

    if (screen) {
        screen.hidden = false;
    }
}


function hideCustomerPairingScreen() {

    const screen =
        document.getElementById(
            "customerPairingScreen"
        );

    if (screen) {
        screen.hidden = true;
    }
}


async function validateCustomerDevice() {

    const deviceUuid =
        getCustomerDeviceUuid();


    if (!deviceUuid) {

        showCustomerPairingScreen();
        return false;
    }


    const {
        data,
        error
    } =
        await supabaseClient.rpc(
            "validate_customer_device",
            {
                p_device_uuid:
                    deviceUuid
            }
        );


    if (
        error ||
        data !== true
    ) {

        localStorage.removeItem(
            CUSTOMER_DEVICE_STORAGE_KEY
        );

        showCustomerPairingScreen();

        return false;
    }


    hideCustomerPairingScreen();

    return true;
}


async function pairCustomerDevice() {

    const input =
        document.getElementById(
            "customerPairingCode"
        );

    const button =
        document.getElementById(
            "pairCustomerDevice"
        );

    const message =
        document.getElementById(
            "customerPairingMessage"
        );


    const pairingCode =
        input?.value.trim();


    if (!pairingCode) {

        if (message) {

            message.hidden = false;

            message.textContent =
                "Syötä parituskoodi.";
        }

        return;
    }


    if (button) {
        button.disabled = true;
    }


    if (message) {

        message.hidden = false;

        message.textContent =
            "Yhdistetään...";
    }


    const {
        data,
        error
    } =
        await supabaseClient.rpc(
            "pair_customer_device",
            {
                p_pairing_code:
                    pairingCode
            }
        );


    if (
        error ||
        !data
    ) {

        if (button) {
            button.disabled = false;
        }

        if (message) {

            message.textContent =
                "Parituskoodi ei kelpaa tai se on jo käytetty.";
        }

        return;
    }


    localStorage.setItem(
        CUSTOMER_DEVICE_STORAGE_KEY,
        data
    );


    if (input) {
        input.value = "";
    }


    if (message) {

        message.textContent =
            "Tabletti yhdistetty ✓";
    }


    setTimeout(
        () => {

            hideCustomerPairingScreen();

        },
        500
    );
}


document.addEventListener(
    "DOMContentLoaded",
    () => {

        const pairingButton =
            document.getElementById(
                "pairCustomerDevice"
            );


        pairingButton
            ?.addEventListener(
                "click",
                pairCustomerDevice
            );


        validateCustomerDevice();

    }
);

/* Hallintapaneelin etäuloskirjaus. Palvelin mitätöi vanhan UUID:n heti;
   avoin tabletti tarkistaa sen 15 sekunnin välein ja palatessa näkymään. */
let lastCustomerPairingUuid = localStorage.getItem(CUSTOMER_DEVICE_STORAGE_KEY);
let checkingCustomerPairing = false;
async function checkCustomerPairingRevoked() {
    if (checkingCustomerPairing) return;
    const uuid = localStorage.getItem(CUSTOMER_DEVICE_STORAGE_KEY);
    if (!uuid) {
        if (lastCustomerPairingUuid) {
            lastCustomerPairingUuid = null;
            showCustomerPairingScreen();
            window.location.reload();
        }
        return;
    }
    lastCustomerPairingUuid = uuid;
    checkingCustomerPairing = true;
    try {
        const { data, error } = await supabaseClient.rpc("validate_customer_device", { p_device_uuid: uuid });
        // Yhteysvirhe ei yksin mitätöi paritusta. Suojaus tehdään aina palvelimella.
        if (!error && data === false && localStorage.getItem(CUSTOMER_DEVICE_STORAGE_KEY) === uuid) {
            localStorage.removeItem(CUSTOMER_DEVICE_STORAGE_KEY);
            lastCustomerPairingUuid = null;
            showCustomerPairingScreen();
            // Sivun uudelleenlataus tyhjentää aiemmin ladatut käyttöliittymätiedot.
            window.location.reload();
        }
    } catch (error) {
        // Verkkokatkos: tarkistetaan uudelleen seuraavalla kierroksella.
    } finally {
        checkingCustomerPairing = false;
    }
}
setInterval(checkCustomerPairingRevoked, 15000);
window.addEventListener("focus", checkCustomerPairingRevoked);
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkCustomerPairingRevoked();
});
window.addEventListener("storage", event => {
    if (event.key === CUSTOMER_DEVICE_STORAGE_KEY) checkCustomerPairingRevoked();
});

/* =========================================================
   CUSTOMER TABLET — PRODUCTS
========================================================= */

let products = [];
let cart = [];


const categories = [
    {
        id: "snacks",
        fi: "Naposteltavat",
        en: "Snacks"
    },
    {
        id: "sweets",
        fi: "Makeat",
        en: "Sweets"
    },
    {
        id: "combos",
        fi: "Combot",
        en: "Combos"
    },
    {
        id: "non_alcoholic",
        fi: "Alkoholittomat",
        en: "Non-alcoholic"
    },
    {
        id: "alcohol",
        fi: "Alkoholijuomat",
        en: "Alcohol"
    },
    {
        id: "hot_drinks",
        fi: "Kuumat juomat",
        en: "Hot drinks"
    }
];


let currentLanguage = "fi";


let activeCategory = "snacks";


/* =========================================================
   LOAD PRODUCTS
========================================================= */

async function loadProducts() {

    const { data, error } = await supabaseClient
        .from("customer_products")
.select(
    "id, category, price, name_fi, name_en, available, sort_order"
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

    renderProducts();
}


/* =========================================================
   RENDER PRODUCTS
========================================================= */

function renderProducts(
    categoryId = activeCategory
) {

    activeCategory = categoryId;


    const menu =
        document.getElementById("tabletMenu");

    if (!menu) {
        return;
    }


    menu.replaceChildren();


    /* CATEGORY NAVIGATION */

    const navigation =
        document.createElement("nav");

    navigation.className =
        "category-navigation";


    categories.forEach((category) => {

        const button =
            document.createElement("button");

        button.type = "button";
        button.className = "category-button";
        button.textContent = category[currentLanguage];


        if (category.id === activeCategory) {
            button.classList.add("active");
        }


        button.addEventListener(
            "click",
            () => {
                renderProducts(category.id);
            }
        );


        navigation.appendChild(button);

    });


    menu.appendChild(navigation);


    /* ACTIVE CATEGORY */

    const category =
        categories.find(
            (item) =>
                item.id === activeCategory
        );


    if (!category) {
        return;
    }


    const categoryProducts =
        products.filter(
            (product) =>
                product.category === category.id
        );


    const section =
        document.createElement("section");

    section.className =
        "product-category";


    const heading =
        document.createElement("h2");

    heading.textContent =
    category[currentLanguage];

    section.appendChild(heading);


    const grid =
        document.createElement("div");

    grid.className =
        "product-grid";


    categoryProducts.forEach((product) => {

        const card =
            document.createElement("article");

        card.className =
            "product-card";


        const name =
            document.createElement("h3");

        name.textContent =
    currentLanguage === "fi"
        ? product.name_fi
        : product.name_en;


        const price =
            document.createElement("div");

        price.className =
            "product-price";

        price.textContent =
            `${Number(product.price).toFixed(2)} €`;


        card.appendChild(name);
        card.appendChild(price);


        /* PRODUCT'S OWN CART CONTROL */

        const cartItem =
            cart.find(
                (item) =>
                    item.product.id === product.id
            );


        if (!cartItem) {

            const addButton =
                document.createElement("button");

            addButton.type = "button";
            addButton.className = "add-product";
            addButton.textContent = "Lisää";


            addButton.addEventListener(
                "click",
                () => {
                    addToCart(product);
                }
            );


            card.appendChild(addButton);

        } else {

            const controls =
                document.createElement("div");

            controls.className =
                "quantity-controls";


            const minus =
                document.createElement("button");

            minus.type = "button";
            minus.className = "quantity-button";
            minus.textContent = "−";


            const quantity =
                document.createElement("span");

            quantity.className =
                "selected-quantity";

            quantity.textContent =
                `${cartItem.quantity} valittu`;


            const plus =
                document.createElement("button");

            plus.type = "button";
            plus.className = "quantity-button";
            plus.textContent = "+";


            minus.addEventListener(
                "click",
                () => {
                    removeFromCart(product);
                }
            );


            plus.addEventListener(
                "click",
                () => {
                    addToCart(product);
                }
            );


            controls.appendChild(minus);
            controls.appendChild(quantity);
            controls.appendChild(plus);

            card.appendChild(controls);

        }


        grid.appendChild(card);

    });


    section.appendChild(grid);
    menu.appendChild(section);

}


/* =========================================================
   CART
========================================================= */

function addToCart(product) {

    const existingItem =
        cart.find(
            (item) =>
                item.product.id === product.id
        );


    if (existingItem) {

        existingItem.quantity += 1;

    } else {

        cart.push({
            product: product,
            quantity: 1
        });

    }


    updateCartCount();
    renderProducts();
    renderCart();
}


function removeFromCart(product) {

    const existingItem =
        cart.find(
            (item) =>
                item.product.id === product.id
        );


    if (!existingItem) {
        return;
    }


    existingItem.quantity -= 1;


    if (existingItem.quantity <= 0) {

        cart =
            cart.filter(
                (item) =>
                    item.product.id !== product.id
            );

    }


    updateCartCount();
    renderProducts();
    renderCart();
}


function updateCartCount() {

    const cartCount =
        document.getElementById("cartCount");


    if (!cartCount) {
        return;
    }


    const totalQuantity =
        cart.reduce(
            (total, item) =>
                total + item.quantity,
            0
        );


    cartCount.textContent =
        totalQuantity;
}

/* =========================================================
   CART PANEL
========================================================= */

function openCart() {

    const overlay =
        document.getElementById("cartOverlay");

    if (!overlay) {
        return;
    }

    renderCart();

    overlay.hidden = false;
}


function closeCart() {

    const overlay =
        document.getElementById("cartOverlay");

    if (!overlay) {
        return;
    }

    overlay.hidden = true;
}


function renderCart() {

    const cartItems =
        document.getElementById("cartItems");

    const cartTotal =
        document.getElementById("cartTotal");


    if (!cartItems || !cartTotal) {
        return;
    }


    cartItems.replaceChildren();


    if (cart.length === 0) {

        const emptyMessage =
            document.createElement("p");

        emptyMessage.className =
            "cart-empty";

        emptyMessage.textContent =
            "Ostoskori on tyhjä.";

        cartItems.appendChild(
            emptyMessage
        );

    } else {

        cart.forEach((item) => {

            const row =
                document.createElement("div");

            row.className =
                "cart-item";


            const info =
                document.createElement("div");

            info.className =
                "cart-item-info";


            const name =
                document.createElement("strong");

            name.textContent =
                item.product.name_fi;


            const details =
                document.createElement("span");

            const rowTotal =
                Number(item.product.price) *
                item.quantity;

            details.textContent =
                `${item.quantity} × ${Number(item.product.price).toFixed(2)} €`;


            info.appendChild(name);
            info.appendChild(details);


            const price =
                document.createElement("strong");

            price.className =
                "cart-item-price";

            price.textContent =
                `${rowTotal.toFixed(2)} €`;


            row.appendChild(info);
            row.appendChild(price);

            cartItems.appendChild(row);

        });

    }


    const total =
        cart.reduce(
            (sum, item) =>
                sum +
                (
                    Number(item.product.price) *
                    item.quantity
                ),
            0
        );


cartTotal.textContent =
    `${total.toFixed(2)} €`;


const sendRoomOrderButton =
    document.getElementById(
        "sendRoomOrder"
    );


if (sendRoomOrderButton) {

    sendRoomOrderButton.disabled =
        cart.length === 0;
}

}

/* =========================================================
   SEND ROOM ORDER
========================================================= */
async function sendRoomOrder() {

    if (cart.length === 0) {
        return;
    }


    const deviceUuid =
        getCustomerDeviceUuid();


    if (!deviceUuid) {

        showCustomerPairingScreen();
        return;
    }


    const orderButton =
        document.getElementById(
            "sendRoomOrder"
        );

    const orderMessage =
        document.getElementById(
            "orderMessage"
        );


    if (orderButton) {

        orderButton.disabled =
            true;

        orderButton.textContent =
            currentLanguage === "fi"
                ? "Lähetetään..."
                : "Sending...";
    }


    if (orderMessage) {

        orderMessage.hidden =
            true;
    }


    const items =
        cart.map(
            item => ({
                product_id:
                    item.product.id,

                quantity:
                    item.quantity
            })
        );


    const {
        data,
        error
    } =
        await supabaseClient.rpc(
            "customer_create_room_order",
            {
                p_device_uuid:
                    deviceUuid,

                p_items:
                    items
            }
        );


    if (error) {

        console.error(
            "Could not create room order:",
            error
        );


        if (orderButton) {

            orderButton.disabled =
                false;

            orderButton.textContent =
                currentLanguage === "fi"
                    ? "Lähetä tilaus"
                    : "Send order";
        }


        if (orderMessage) {

            orderMessage.hidden =
                false;

            if (
                error.message
                    ?.toLowerCase()
                    .includes(
                        "no active booking"
                    )
            ) {

                orderMessage.textContent =
                    currentLanguage === "fi"
                        ? "Tälle huoneelle ei löytynyt aktiivista varausta."
                        : "No active booking was found for this room.";

            } else {

    orderMessage.textContent =
        `Virhe: ${error.message}`;
}
        }


        return;
    }


    cart = [];

    updateCartCount();
    renderProducts();
    renderCart();


    if (orderMessage) {

        orderMessage.hidden =
            false;

        orderMessage.textContent =
            currentLanguage === "fi"
                ? `Tilaus lähetetty ✓ #${data}`
                : `Order sent ✓ #${data}`;
    }


    if (orderButton) {

        orderButton.disabled =
            true;

        orderButton.textContent =
            currentLanguage === "fi"
                ? "Tilaus lähetetty ✓"
                : "Order sent ✓";
    }


    setTimeout(
        () => {
            closeCart();
        },
        1200
    );
}


/* =========================================================
   CART EVENTS
========================================================= */

const cartButton =
    document.getElementById("cartButton");

const cartClose =
    document.getElementById("cartClose");

const sendRoomOrderButton =
    document.getElementById(
        "sendRoomOrder"
    );

if (cartButton) {

    cartButton.addEventListener(
        "click",
        openCart
    );

}


if (cartClose) {

    cartClose.addEventListener(
        "click",
        closeCart
    );

}

if (sendRoomOrderButton) {

    sendRoomOrderButton.addEventListener(
        "click",
        sendRoomOrder
    );
}

/* =========================================================
   STAFF CALL
========================================================= */

const staffCallButton =
    document.getElementById("staffCallButton");

const staffCallOverlay =
    document.getElementById("staffCallOverlay");

const staffCallCancel =
    document.getElementById("staffCallCancel");

const staffCallConfirm =
    document.getElementById("staffCallConfirm");


function openStaffCall() {

    if (!staffCallOverlay) {
        return;
    }

    staffCallOverlay.hidden = false;
}


function closeStaffCall() {

    if (!staffCallOverlay) {
        return;
    }

    staffCallOverlay.hidden = true;
}


if (staffCallButton) {

    staffCallButton.addEventListener(
        "click",
        openStaffCall
    );
}


if (staffCallCancel) {

    staffCallCancel.addEventListener(
        "click",
        closeStaffCall
    );
}


if (staffCallConfirm) {

    staffCallConfirm.addEventListener(
        "click",
        async () => {

            const deviceUuid =
                getCustomerDeviceUuid();


            if (!deviceUuid) {

                showCustomerPairingScreen();
                return;
            }


            staffCallConfirm.disabled = true;

            staffCallConfirm.textContent =
                currentLanguage === "fi"
                    ? "Lähetetään..."
                    : "Sending...";


            const {
                data,
                error
            } =
                await supabaseClient.rpc(
                    "customer_create_service_call",
                    {
                        p_device_uuid:
                            deviceUuid
                    }
                );


            if (error) {

                console.error(
                    "Staff call failed:",
                    error
                );

                staffCallConfirm.disabled = false;

                staffCallConfirm.textContent =
                    currentLanguage === "fi"
                        ? "Yritä uudelleen"
                        : "Try again";

                return;
            }


            staffCallConfirm.textContent =
                currentLanguage === "fi"
                    ? "Kutsu lähetetty ✓"
                    : "Staff called ✓";


            setTimeout(
                () => {

                    closeStaffCall();

                    staffCallConfirm.disabled =
                        false;

                    staffCallConfirm.textContent =
                        currentLanguage === "fi"
                            ? "Kutsu henkilökunta"
                            : "Call staff";

                },
                900
            );
        }
    );
}


/* =========================================================
   LANGUAGE SWITCHER
========================================================= */

const languageFi =
    document.getElementById("languageFi");

const languageEn =
    document.getElementById("languageEn");


function setLanguage(language) {

    currentLanguage = language;

    document.documentElement.lang =
        currentLanguage;


    languageFi.classList.toggle(
        "active",
        currentLanguage === "fi"
    );

    languageEn.classList.toggle(
        "active",
        currentLanguage === "en"
    );


    /* STAFF CALL */

    const staffCallText =
        document.getElementById("staffCallText");

    const staffCallTitle =
        document.getElementById("staffCallTitle");

    const staffCallDescription =
        document.getElementById("staffCallDescription");


    if (currentLanguage === "fi") {

        if (staffCallText) {
            staffCallText.textContent =
                "Kutsu henkilökunta";
        }

        if (staffCallTitle) {
            staffCallTitle.textContent =
                "Kutsutaanko henkilökunta?";
        }

        if (staffCallDescription) {
            staffCallDescription.textContent =
                "Henkilökunta saa ilmoituksen ja tulee huoneeseesi.";
        }

        if (staffCallCancel) {
            staffCallCancel.textContent =
                "Peruuta";
        }

        if (staffCallConfirm) {
            staffCallConfirm.textContent =
                "Kutsu henkilökunta";
        }

    } else {

        if (staffCallText) {
            staffCallText.textContent =
                "Call staff";
        }

        if (staffCallTitle) {
            staffCallTitle.textContent =
                "Call staff to your room?";
        }

        if (staffCallDescription) {
            staffCallDescription.textContent =
                "Our staff will be notified and come to your room.";
        }

        if (staffCallCancel) {
            staffCallCancel.textContent =
                "Cancel";
        }

        if (staffCallConfirm) {
            staffCallConfirm.textContent =
                "Call staff";
        }
    }


    renderProducts();
    renderCart();
}


languageFi.addEventListener(
    "click",
    () => setLanguage("fi")
);


languageEn.addEventListener(
    "click",
    () => setLanguage("en")
);


/* =========================================================
   START
========================================================= */

loadProducts();
