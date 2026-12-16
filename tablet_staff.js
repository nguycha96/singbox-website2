/* =========================================================
   STAFF TABLET — DEVICE PAIRING
========================================================= */

const STAFF_SUPABASE_URL =
    "https://tikatiahzawstvrdqfix.supabase.co";

const STAFF_SUPABASE_KEY =
    "sb_publishable_ZfYe1fy7Dxu59HfTLSQ7Cw_EK0xGl34";


const staffSupabaseClient =
    supabase.createClient(
        STAFF_SUPABASE_URL,
        STAFF_SUPABASE_KEY
    );


const STAFF_DEVICE_STORAGE_KEY =
    "singbox-staff-device-uuid";


const staffApp =
    document.getElementById(
        "staffApp"
    );

const staffPairingScreen =
    document.getElementById(
        "staffPairingScreen"
    );

const staffPairingCode =
    document.getElementById(
        "staffPairingCode"
    );

const pairStaffDeviceButton =
    document.getElementById(
        "pairStaffDevice"
    );

const staffPairingMessage =
    document.getElementById(
        "staffPairingMessage"
    );


function showPairingScreen() {

    if (staffApp) {
        staffApp.hidden = true;
    }

    if (staffPairingScreen) {
        staffPairingScreen.hidden = false;
    }
}


function showStaffApp() {

    if (staffPairingScreen) {
        staffPairingScreen.hidden = true;
    }

    if (staffApp) {
        staffApp.hidden = false;
    }
}


async function validateStoredStaffDevice() {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    if (!deviceUuid) {

        showPairingScreen();
        return;
    }


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "validate_staff_device",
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
            STAFF_DEVICE_STORAGE_KEY
        );

        showPairingScreen();

        return;
    }


    showStaffApp();
}


async function pairStaffDevice() {

    const pairingCode =
        staffPairingCode
            ?.value
            .trim();


    if (!pairingCode) {

        staffPairingMessage.hidden =
            false;

        staffPairingMessage.textContent =
            "Syötä parituskoodi.";

        return;
    }


    pairStaffDeviceButton.disabled =
        true;


    staffPairingMessage.hidden =
        false;

    staffPairingMessage.textContent =
        "Yhdistetään...";


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "pair_staff_device",
            {
                p_pairing_code:
                    pairingCode
            }
        );


    if (
        error ||
        !data
    ) {

        pairStaffDeviceButton.disabled =
            false;

        staffPairingMessage.textContent =
            "Parituskoodi ei kelpaa tai se on jo käytetty.";

        return;
    }


    localStorage.setItem(
        STAFF_DEVICE_STORAGE_KEY,
        data
    );


    staffPairingMessage.textContent =
        "Tabletti yhdistetty.";


    staffPairingCode.value =
        "";


    setTimeout(
        () => {

            showStaffApp();

        },
        500
    );
}


pairStaffDeviceButton
    ?.addEventListener(
        "click",
        pairStaffDevice
    );


if (staffApp) {
    staffApp.hidden = true;
}


validateStoredStaffDevice();

/* Hallintapaneelin etäuloskirjaus. Palvelin mitätöi vanhan UUID:n heti;
   avoin tabletti tarkistaa sen 15 sekunnin välein ja palatessa näkymään. */
let lastStaffPairingUuid = localStorage.getItem(STAFF_DEVICE_STORAGE_KEY);
let checkingStaffPairing = false;
async function checkStaffPairingRevoked() {
    if (checkingStaffPairing) return;
    const uuid = localStorage.getItem(STAFF_DEVICE_STORAGE_KEY);
    if (!uuid) {
        if (lastStaffPairingUuid) {
            lastStaffPairingUuid = null;
            showPairingScreen();
            window.location.reload();
        }
        return;
    }
    lastStaffPairingUuid = uuid;
    checkingStaffPairing = true;
    try {
        const { data, error } = await staffSupabaseClient.rpc("validate_staff_device", { p_device_uuid: uuid });
        // Yhteysvirhe ei yksin mitätöi paritusta. Suojaus tehdään aina palvelimella.
        if (!error && data === false && localStorage.getItem(STAFF_DEVICE_STORAGE_KEY) === uuid) {
            localStorage.removeItem(STAFF_DEVICE_STORAGE_KEY);
            lastStaffPairingUuid = null;
            showPairingScreen();
            // Sivun uudelleenlataus tyhjentää aiemmin ladatut käyttöliittymätiedot.
            window.location.reload();
        }
    } catch (error) {
        // Verkkokatkos: tarkistetaan uudelleen seuraavalla kierroksella.
    } finally {
        checkingStaffPairing = false;
    }
}
setInterval(checkStaffPairingRevoked, 15000);
window.addEventListener("focus", checkStaffPairingRevoked);
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkStaffPairingRevoked();
});
window.addEventListener("storage", event => {
    if (event.key === STAFF_DEVICE_STORAGE_KEY) checkStaffPairingRevoked();
});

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
   STAFF — INTEGRATED NOTICE (replaces browser alerts)
   Uses the existing confirmation modal's visual styles.
========================================================= */

function showStaffNotice(message, title = "Ilmoitus") {
    return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.className = "staff-modal-overlay";
        overlay.setAttribute("role", "presentation");

        const modal = document.createElement("div");
        modal.className = "staff-modal";
        modal.setAttribute("role", "alertdialog");
        modal.setAttribute("aria-modal", "true");

        const eyebrow = document.createElement("div");
        eyebrow.className = "staff-modal-eyebrow";
        eyebrow.textContent = "SiNG BOX";

        const heading = document.createElement("h3");
        heading.textContent = title;

        const detail = document.createElement("p");
        detail.textContent = message;

        const actions = document.createElement("div");
        actions.className = "staff-modal-actions";

        const dismissButton = document.createElement("button");
        dismissButton.type = "button";
        dismissButton.className = "staff-modal-confirm";
        dismissButton.textContent = "OK";

        actions.appendChild(dismissButton);
        modal.append(eyebrow, heading, detail, actions);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        document.body.classList.add("staff-modal-open");

        const previousFocus = document.activeElement;
        const close = () => {
            document.removeEventListener("keydown", onKeyDown);
            overlay.remove();
            document.body.classList.remove("staff-modal-open");
            if (previousFocus?.isConnected && previousFocus.focus) {
                previousFocus.focus();
            }
            resolve();
        };
        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                close();
            }
        };

        dismissButton.addEventListener("click", close, { once: true });
        document.addEventListener("keydown", onKeyDown);
        dismissButton.focus();
    });
}

/* =========================================================
   CLOCK
========================================================= */

function updateClock() {

    const clock =
        document.getElementById("staffClock");

    if (!clock) {
        return;
    }

    clock.textContent =
        new Intl.DateTimeFormat(
            "fi-FI",
            {
                hour: "2-digit",
                minute: "2-digit"
            }
        ).format(new Date());
}


updateClock();

setInterval(
    updateClock,
    30000
);

/* =========================================================
   VIEW SWITCH
========================================================= */

const staffViewButtons =
    document.querySelectorAll(
        ".staff-view-button"
    );


const roomsView =
    document.getElementById(
        "roomsView"
    );


const commonView =
    document.getElementById(
        "commonView"
    );


const staffViewTitle =
    document.getElementById(
        "staffViewTitle"
    );


const staffViewDescription =
    document.getElementById(
        "staffViewDescription"
    );


staffViewButtons.forEach((button) => {

    button.addEventListener(
        "click",
        () => {

            const view =
                button.dataset.view;


            staffViewButtons.forEach(
                (item) => {

                    item.classList.toggle(
                        "active",
                        item === button
                    );

                }
            );


            const showRooms =
                view === "rooms";


            roomsView.hidden =
                !showRooms;

            commonView.hidden =
                showRooms;


            if (showRooms) {

                staffViewTitle.textContent =
                    "Huoneet";

                staffViewDescription.textContent =
                    "Varaukset, tilaukset ja henkilökuntakutsut";

            } else {

                staffViewTitle.textContent =
                    "Yhteistila";

                staffViewDescription.textContent =
                    "Pöytätilaukset ja henkilökuntakutsut";
            }

        }
    );

});

/* =========================================================
   ORDER ITEM ACTIONS
========================================================= */

async function deliverOrderItem(
    orderItemId,
    quantity
) {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "staff_deliver_order_item",
            {
                p_device_uuid:
                    deviceUuid,

                p_order_item_id:
                    Number(orderItemId),

                p_quantity:
                    Number(quantity)
            }
        );


    if (
        error ||
        data !== true
    ) {

        console.error(
            "Could not deliver order item:",
            error
        );

        return false;
    }


    await loadRooms(true);

    return true;
}


async function cancelOrderItem(
    orderItemId,
    quantity
) {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "staff_cancel_order_item",
            {
                p_device_uuid:
                    deviceUuid,

                p_order_item_id:
                    Number(orderItemId),

                p_quantity:
                    Number(quantity),

                p_note:
                    null
            }
        );


    if (
        error ||
        data !== true
    ) {

        console.error(
            "Could not cancel order item:",
            error
        );

        return false;
    }


    await loadRooms(true);

    return true;
}


async function restoreOrderItem(
    orderItemId,
    quantity
) {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "staff_restore_order_item",
            {
                p_device_uuid:
                    deviceUuid,

                p_order_item_id:
                    Number(orderItemId),

                p_quantity:
                    Number(quantity),

                p_note:
                    "Peruutus palautettu staff-tabletilta"
            }
        );


    if (
        error ||
        data !== true
    ) {

        console.error(
            "Could not restore order item:",
            error
        );

        return false;
    }


    await loadRooms(true);

    return true;
}


/* =========================================================
   MARK ROOM ORDERS DELIVERED
========================================================= */

async function markRoomOrdersDelivered(orderIds) {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );

    if (!deviceUuid) {
        showPairingScreen();
        return false;
    }

    const uniqueOrderIds =
        [...new Set(orderIds.map(Number))];

    if (
        uniqueOrderIds.length === 0 ||
        uniqueOrderIds.some(
            id => !Number.isSafeInteger(id) || id <= 0
        )
    ) {
        return false;
    }

    for (const orderId of uniqueOrderIds) {

        const {
            data,
            error
        } =
            await staffSupabaseClient.rpc(
                "staff_mark_order_delivered",
                {
                    p_device_uuid:
                        deviceUuid,

                    p_order_id:
                        orderId
                }
            );

        if (
            error ||
            data !== true
        ) {
            console.error(
                "Could not deliver room order:",
                orderId,
                error
            );

            await loadRooms();
            return false;
        }
    }

    await loadRooms();

    return true;
}
  

/* =========================================================
   MARK BOOKING PAID
========================================================= */

async function markBookingPaid(
    bookingId
) {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    if (!deviceUuid) {

        showPairingScreen();
        return false;
    }


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "staff_mark_booking_paid",
            {
                p_device_uuid:
                    deviceUuid,

                p_booking_id:
                    Number(bookingId)
            }
        );


    if (
        error ||
        Number(data) < 1
    ) {

        console.error(
            "Could not mark booking paid:",
            bookingId,
            error
        );

        return false;
    }


    await loadRooms(true);

    return true;
}

/* =========================================================
   ORDER DISCOUNTS — staged user interface
   The read-only preview RPC must be installed before controls appear.
   Existing payment flow remains unchanged if that RPC is unavailable.
========================================================= */

function staffEuro(value) {
    return Number(value).toLocaleString("fi-FI", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + " €";
}

// Yhtenäinen prosenttinäyttö huoneissa ja yhteistilassa.
function staffPercent(value) {
    return Number(value).toLocaleString("fi-FI", { maximumFractionDigits: 2 });
}

function staffDiscountSummary(discounts) {
    const groups = new Map();
    for (const discount of discounts) {
        const percent = Number(discount.discount_percent);
        const quantity = Number(discount.quantity);
        if (!Number.isFinite(percent) || percent <= 0 ||
            !Number.isInteger(quantity) || quantity <= 0) continue;
        groups.set(percent, (groups.get(percent) || 0) + quantity);
    }
    const parts = Array.from(groups, ([percent, quantity]) =>
        groups.size === 1
            ? `${quantity} kpl alennettu · −${staffPercent(percent)} %`
            : `${quantity} kpl −${staffPercent(percent)} %`
    );
    return parts.join(" · ");
}

async function showStaffOrderDiscountDialog(order) {
    const deviceUuid = localStorage.getItem(STAFF_DEVICE_STORAGE_KEY);
    if (!deviceUuid) {
        showPairingScreen();
        return;
    }

    const original = Number(order.original_amount);
    if (!Number.isFinite(original) || original <= 0 ||
        order.fully_processed !== true) {
        await showStaffNotice("Tilauksen kaikki tuotteet on käsiteltävä ennen alennusta.");
        return;
    }

    const overlay = document.createElement("div");
    overlay.className = "staff-modal-overlay";
    overlay.setAttribute("role", "presentation");

    const modal = document.createElement("div");
    modal.className = "staff-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Tilauksen alennus");

    const eyebrow = document.createElement("div");
    eyebrow.className = "staff-modal-eyebrow";
    eyebrow.textContent = "SiNG BOX";

    const heading = document.createElement("h3");
    heading.textContent = `Tilauksen #${order.order_id} alennus`;

    const form = document.createElement("form");
    form.style.cssText = "display:flex;flex-direction:column;gap:12px;";

    const percentLabel = document.createElement("label");
    percentLabel.textContent = "Alennus (%)";
    const percentInput = document.createElement("input");
    percentInput.type = "number";
    percentInput.min = "0";
    percentInput.max = "100";
    percentInput.step = "0.01";
    percentInput.required = true;
    percentInput.value = String(order.discount_percent ?? 0);
    percentInput.style.width = "100%";
    percentLabel.appendChild(percentInput);

    const reasonLabel = document.createElement("label");
    reasonLabel.textContent = "Alennuksen syy (pakollinen, jos alennus yli 0 %)";
    const reasonInput = document.createElement("textarea");
    reasonInput.rows = 2;
    reasonInput.maxLength = 500;
    reasonInput.value = order.discount_reason || "";
    reasonInput.placeholder = "Esim. ystäväalennus";
    reasonInput.style.width = "100%";
    reasonLabel.appendChild(reasonInput);

    const preview = document.createElement("p");
    preview.style.fontWeight = "700";
    const message = document.createElement("p");
    message.setAttribute("role", "status");

    function updatePreview() {
        const percent = Number(percentInput.value);
        if (percentInput.value.trim() === "" || !Number.isFinite(percent) ||
            percent < 0 || percent > 100 ||
            Math.abs(percent * 100 - Math.round(percent * 100)) > 0.000001) {
            preview.textContent = "Anna alennus välillä 0–100 % (enintään 2 desimaalia).";
            return;
        }
        const cents = Math.round(Math.round(original * 100) * (100 - percent) / 100);
        preview.textContent = `Alkuperäinen ${staffEuro(original)} → maksettava ${staffEuro(cents / 100)}`;
    }
    percentInput.addEventListener("input", updatePreview);
    updatePreview();

    const actions = document.createElement("div");
    actions.className = "staff-modal-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "SULJE";
    const save = document.createElement("button");
    save.type = "submit";
    save.className = "staff-modal-confirm";
    save.textContent = "TALLENNA ALENNUS";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "staff-modal-cancel staff-discount-remove";
    remove.textContent = "POISTA ALENNUS";
    const hasDiscount = Number(order.discount_percent || 0) > 0;
    if (hasDiscount) actions.appendChild(remove);
    actions.append(cancel, save);
    form.append(percentLabel, reasonLabel, preview, message, actions);
    modal.append(eyebrow, heading, form);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    document.body.classList.add("staff-modal-open");

    const previousFocus = document.activeElement;
    let busy = false;
    function setBusy(value) {
        busy = value;
        save.disabled = cancel.disabled = remove.disabled = value;
        percentInput.disabled = reasonInput.disabled = value;
    }
    const onKeyDown = (event) => {
        if (event.key === "Escape" && !busy) close();
    };
    function close() {
        if (busy) return;
        document.removeEventListener("keydown", onKeyDown);
        overlay.remove();
        document.body.classList.remove("staff-modal-open");
        if (previousFocus?.isConnected && previousFocus.focus) previousFocus.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    cancel.addEventListener("click", close);

    async function saveDiscount(percent, reason) {
        setBusy(true);
        message.textContent = "Tarkistetaan tilauksen tiedot...";
        try {
            const [latestPreviewResponse, latestDiscountsResponse] = await Promise.all([
                staffSupabaseClient.rpc('staff_get_order_discount_totals', { p_device_uuid: deviceUuid }),
                staffSupabaseClient.rpc('staff_get_item_discount_details', { p_device_uuid: deviceUuid })
            ]);
            if (latestPreviewResponse.error || latestDiscountsResponse.error ||
                !Array.isArray(latestPreviewResponse.data) ||
                !Array.isArray(latestDiscountsResponse.data)) {
                throw new Error('Tilauksen tietoja ei voitu tarkistaa');
            }
            const latestOrder = latestPreviewResponse.data.find(
                row => Number(row.order_id) === Number(order.order_id)
            );
            if (!latestOrder || latestOrder.fully_processed !== true ||
                latestDiscountsResponse.data.some(d => Number(d.order_id) === Number(order.order_id)) ||
                Math.round(Number(latestOrder.original_amount) * 100) !== Math.round(original * 100) ||
                Number(latestOrder.discount_percent || 0) !== Number(order.discount_percent || 0) ||
                String(latestOrder.discount_reason || "") !== String(order.discount_reason || "")) {
                throw new Error('Tilauksen tila on muuttunut');
            }
            message.textContent = "Tallennetaan...";
            const { error } = await staffSupabaseClient.rpc("staff_set_order_discount", {
                p_device_uuid: deviceUuid,
                p_order_id: Number(order.order_id),
                p_discount_percent: percent,
                p_reason: percent === 0 ? null : reason
            });
            if (error) throw error;
            message.textContent = percent === 0 ? "Alennus poistettu." : "Alennus tallennettu.";
            setBusy(false);
            close();
            await loadRooms(true);
        } catch (error) {
            console.error("Alennuksen tallennus epäonnistui:", error);
            message.textContent = "Alennusta ei voitu tallentaa. Tarkista tilauksen tila.";
            setBusy(false);
        }
    }

    async function confirmRemoval() {
        if (busy) return;
        setBusy(true);
        const confirmed = await window.openStaffConfirm(
            `Poistetaanko koko tilauksen −${staffPercent(order.discount_percent)} % alennus?`,
            "Vahvista poisto"
        );
        if (!confirmed) {
            setBusy(false);
            remove.focus();
            return;
        }
        await saveDiscount(0, null);
    }

    remove.addEventListener("click", confirmRemoval);
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (busy) return;
        const percent = Number(percentInput.value);
        const reason = reasonInput.value.trim();
        if (percentInput.value.trim() === "" || !Number.isFinite(percent) ||
            percent < 0 || percent > 100 ||
            Math.abs(percent * 100 - Math.round(percent * 100)) > 0.000001) {
            message.textContent = "Tarkista alennusprosentti.";
            return;
        }
        if (percent > 0 && (reason.length < 3 || reason.length > 500)) {
            message.textContent = "Kirjoita alennuksen syy (3–500 merkkiä).";
            return;
        }
        if (percent === 0 && hasDiscount) {
            await confirmRemoval();
        } else {
            await saveDiscount(percent, reason);
        }
    });
    percentInput.focus();
}

/* =========================================================
   ITEM DISCOUNTS — add / remove for unpaid, processed orders
   Each operation is verified by the authorized staff RPC.
========================================================= */

async function showStaffItemDiscountPreview(item, currentDiscounts = []) {
    const qty = Number(item.deliveredQuantity);
    const unitPrice = Number(item.unitPrice);
    const itemId = Number(item.orderItemId);
    const deviceUuid = localStorage.getItem(STAFF_DEVICE_STORAGE_KEY);
    if (!deviceUuid) {
        showPairingScreen();
        return;
    }
    if (!Number.isSafeInteger(itemId) || itemId <= 0 ||
        !Number.isInteger(qty) || qty < 1 ||
        !Number.isFinite(unitPrice) || unitPrice < 0) {
        await showStaffNotice("Tuotteen toimitettu määrä tai hinta puuttuu.");
        return;
    }

    const overlay = document.createElement("div");
    overlay.className = "staff-modal-overlay";
    const modal = document.createElement("div");
    modal.className = "staff-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Tuotekohtainen alennus");
    const heading = document.createElement("h3");
    heading.textContent = `Tuotealennus · ${item.productName}`;
    const description = document.createElement("p");
    description.textContent = `Toimitettu ${qty} kpl · ${staffEuro(unitPrice)} / kpl`;

    const form = document.createElement("form");
    form.style.cssText = "display:flex;flex-direction:column;gap:12px;";
    const quantityLabel = document.createElement("label");
    quantityLabel.textContent = "Alennettavien kappaleiden määrä";
    const quantityInput = document.createElement("input");
    quantityInput.type = "number";
    quantityInput.min = "1";
    quantityInput.step = "1";
    quantityInput.value = "1";
    quantityInput.style.width = "100%";
    quantityLabel.appendChild(quantityInput);

    const percentLabel = document.createElement("label");
    percentLabel.textContent = "Alennus (%)";
    const percentInput = document.createElement("input");
    percentInput.type = "number";
    percentInput.min = "0.01";
    percentInput.max = "100";
    percentInput.step = "0.01";
    percentInput.value = "50";
    percentInput.style.width = "100%";
    percentLabel.appendChild(percentInput);

    const reasonLabel = document.createElement("label");
    reasonLabel.textContent = "Alennuksen syy (3–500 merkkiä)";
    const reasonInput = document.createElement("textarea");
    reasonInput.rows = 2;
    reasonInput.maxLength = 500;
    reasonInput.placeholder = "Esim. henkilökuntaetu";
    reasonInput.style.width = "100%";
    reasonLabel.appendChild(reasonInput);

    const preview = document.createElement("p");
    preview.style.fontWeight = "700";
    const existing = document.createElement("p");
    existing.style.fontSize = "0.85rem";
    const message = document.createElement("p");
    message.setAttribute("role", "status");
    const discountedQty = currentDiscounts.reduce(
        (total, d) => total + Number(d.quantity || 0), 0
    );
    const remaining = Math.max(0, qty - discountedQty);
    quantityInput.max = String(remaining);
    existing.textContent = discountedQty > 0
        ? `Alennettu jo ${discountedQty} kpl · alennettavissa vielä ${remaining} kpl.`
        : "Tälle tuoteriville ei ole vielä annettu alennuksia.";

    function isValid() {
        const count = Number(quantityInput.value);
        const percent = Number(percentInput.value);
        const reason = reasonInput.value.trim();
        return Number.isInteger(count) && count >= 1 && count <= remaining &&
            Number.isFinite(percent) && percent > 0 && percent <= 100 &&
            Math.abs(percent * 100 - Math.round(percent * 100)) < 0.000001 &&
            reason.length >= 3 && reason.length <= 500;
    }
    function refresh() {
        const count = Number(quantityInput.value);
        const percent = Number(percentInput.value);
        if (!Number.isInteger(count) || count < 1 || count > remaining ||
            !Number.isFinite(percent) || percent <= 0 || percent > 100 ||
            Math.abs(percent * 100 - Math.round(percent * 100)) > 0.000001) {
            preview.textContent = remaining === 0
                ? "Kaikki toimitetut kappaleet on jo alennettu."
                : "Tarkista määrä ja alennusprosentti.";
            return;
        }
        const originalCents = Math.round(unitPrice * 100) * count;
        const discountCents = Math.round(originalCents * percent / 100);
        preview.textContent =
            `${count} kpl: ${staffEuro(originalCents / 100)} → ${staffEuro((originalCents - discountCents) / 100)}`;
    }
    quantityInput.addEventListener("input", refresh);
    percentInput.addEventListener("input", refresh);
    refresh();

    const actions = document.createElement("div");
    actions.className = "staff-modal-actions";
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.textContent = "SULJE";
    const saveButton = document.createElement("button");
    saveButton.type = "submit";
    saveButton.className = "staff-modal-confirm";
    saveButton.textContent = "TALLENNA ALENNUS";
    saveButton.disabled = remaining === 0;
    actions.append(closeButton, saveButton);
    form.append(quantityLabel, percentLabel, reasonLabel, preview, existing);

    if (currentDiscounts.length > 0) {
        const historyHeading = document.createElement("strong");
        historyHeading.textContent = "Voimassa olevat alennukset";
        form.appendChild(historyHeading);
        for (const discount of currentDiscounts) {
            const discountId = Number(discount.discount_id);
            const row = document.createElement("div");
            row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;";
            const label = document.createElement("span");
            label.textContent = `${discount.quantity} kpl · −${staffPercent(discount.discount_percent)} % · ${discount.reason}`;
            const remove = document.createElement("button");
            remove.type = "button";
            remove.textContent = "POISTA ALENNUS";
            remove.className = "mark-order-delivered";
            remove.style.cssText = "width:auto;padding:8px 12px;font-size:0.8rem;";
            remove.addEventListener("click", async () => {
                if (busy) return;
                busy = true;
                setBusy(true);
                const confirmed = await window.openStaffConfirm(
                    `Poistetaanko ${staffPercent(discount.discount_percent)} % tuotealennus (${discount.quantity} kpl)?`,
                    "Vahvista poisto"
                );
                if (!confirmed) {
                    busy = false;
                    setBusy(false);
                    remove.focus();
                    return;
                }
                message.textContent = "Poistetaan alennusta...";
                try {
                    const { error } = await staffSupabaseClient.rpc(
                        "staff_remove_item_discount",
                        { p_device_uuid: deviceUuid, p_discount_id: discountId }
                    );
                    if (error) throw error;
                    busy = false;
                    close();
                    await loadRooms(true);
                } catch (error) {
                    console.error("Tuotealennuksen poisto epäonnistui:", error);
                    message.textContent = "Alennusta ei voitu poistaa. Päivitä tilauksen tiedot ja yritä uudelleen.";
                    busy = false;
                    setBusy(false);
                }
            });
            row.append(label, remove);
            form.appendChild(row);
        }
    }
    form.append(message, actions);
    modal.append(heading, description, form);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    document.body.classList.add("staff-modal-open");
    const oldFocus = document.activeElement;
    const removeButtons = Array.from(form.querySelectorAll("button"))
        .filter(button => button !== closeButton && button !== saveButton);
    let busy = false;
    function setBusy(value) {
        closeButton.disabled = value;
        saveButton.disabled = value || remaining === 0;
        for (const button of removeButtons) button.disabled = value;
        quantityInput.disabled = percentInput.disabled = reasonInput.disabled = value;
    }
    function close() {
        if (busy) return;
        document.removeEventListener("keydown", onKeyDown);
        overlay.remove();
        document.body.classList.remove("staff-modal-open");
        if (oldFocus?.isConnected && oldFocus.focus) oldFocus.focus();
    }
    function onKeyDown(event) {
        if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", onKeyDown);
    closeButton.addEventListener("click", close);
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy) return;
        if (!isValid()) {
            message.textContent = "Tarkista määrä, prosentti ja selite (3–500 merkkiä).";
            return;
        }
        const count = Number(quantityInput.value);
        const percent = Number(percentInput.value);
        const reason = reasonInput.value.trim();
        // Alennus tallennetaan suoraan tästä painikkeesta.
        // Erillinen vahvistusikkuna jäisi avoimen alennusikkunan taakse.
        busy = true;
        setBusy(true);
        message.textContent = "Tallennetaan alennusta...";
        try {
            const { error } = await staffSupabaseClient.rpc("staff_set_item_discount", {
                p_device_uuid: deviceUuid,
                p_order_item_id: itemId,
                p_quantity: count,
                p_discount_percent: percent,
                p_reason: reason
            });
            if (error) throw error;
            busy = false;
            close();
            await loadRooms(true);
        } catch (error) {
            console.error("Tuotealennuksen tallennus epäonnistui:", error);
            message.textContent = "Alennusta ei voitu tallentaa. Tarkista tilauksen tila ja jäljellä oleva määrä.";
            busy = false;
            setBusy(false);
        }
    });
    quantityInput.focus();
}

let lastRoomsRenderKey =
    null;

let roomsLoadedOnce =
    false;

/* =========================================================
   LOAD ROOMS
========================================================= */

let roomsLoadRequestId = 0;

async function loadRooms(force = false) {

    const roomsContainer =
        document.getElementById("staffRooms");

    if (!roomsContainer) {
        return;
    }

    if (
        !force &&
        roomsContainer.querySelector("button:disabled")
    ) {
        return;
    }

    const requestId = ++roomsLoadRequestId;


    if (!roomsLoadedOnce) {

    roomsContainer.textContent =
        "Ladataan huoneita...";
}


    /* ROOMS */

    const {
        data: rooms,
        error: roomsError
    } =
        await supabaseClient
            .from("rooms")
            
.select("id, name, is_active")

            .order(
                "id",
                {
                    ascending: true
                }
            );


    if (roomsError) {

        console.error(
            "Could not load rooms:",
            roomsError
        );

        roomsContainer.textContent =
            "Huoneiden lataus epäonnistui.";

        return;
    }


    /* BOOKINGS
       Huoneet piirretään silti, vaikka varausten haku epäonnistuisi.
    */

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    let bookings = [];


    if (deviceUuid) {

        const {
            data: bookingsData,
            error: bookingsError
        } =
            await supabaseClient.rpc(
    "staff_get_bookings_v2",
    {
        p_device_uuid:
            deviceUuid
    }
);


        if (bookingsError) {

            console.error(
                "Could not load bookings:",
                bookingsError
            );

        } else {

            bookings =
                bookingsData || [];
        }
    }

/* ROOM ORDERS */

// A separate, authorized payment preview prevents the UI from
// mistaking pre-discount totals for amounts due.
let staffOrderPaymentPreviews = null;
let staffItemDiscountDetails = [];
let staffItemDiscountDetailsLoaded = false;

let roomOrders = [];


if (deviceUuid) {

    const {
        data: roomOrdersData,
        error: roomOrdersError
    } =
        await supabaseClient.rpc(
    "staff_get_unpaid_room_orders",
            {
                p_device_uuid:
                    deviceUuid
            }
        );


    if (roomOrdersError) {

        console.error(
            "Could not load room orders:",
            roomOrdersError
        );

    } else {

        roomOrders =
            roomOrdersData || [];
    }
}

// Read-only preview RPC deployed in step 284.
// The current payment controls continue operating as before.
staffOrderPaymentPreviews = null;
if (deviceUuid) {
    const { data: previews, error: previewError } =
        await staffSupabaseClient.rpc(
            "staff_get_order_discount_totals",
            { p_device_uuid: deviceUuid }
        );
    if (!previewError && Array.isArray(previews)) {
        staffOrderPaymentPreviews = previews;
    }
}

// Read existing per-item discounts without opening any write permissions.
staffItemDiscountDetails = [];
staffItemDiscountDetailsLoaded = false;
if (deviceUuid) {
    const { data: discounts, error: detailsError } =
        await staffSupabaseClient.rpc(
            "staff_get_item_discount_details",
            { p_device_uuid: deviceUuid }
        );
    if (!detailsError && Array.isArray(discounts)) {
        staffItemDiscountDetails = discounts;
        staffItemDiscountDetailsLoaded = true;
    } else if (detailsError) {
        console.error("Could not read item discount details:", detailsError);
    }
}

    const now =
    new Date();
   
   if (
    requestId !== roomsLoadRequestId ||
    (
        !force &&
        roomsContainer.querySelector("button:disabled")
    )
) {
    return;
}


const bookingPhases = bookings.map(booking => {
    const start = new Date(
        `${booking.booking_date}T${booking.start_time}`
    );

    const end = new Date(
        `${booking.booking_date}T${booking.end_time}`
    );

    if (end <= start) {
        end.setDate(end.getDate() + 1);
    }

    return {
        id: booking.booking_id,
        phase:
            now < start
                ? "future"
                : now >= end
                    ? "past"
                    : "current"
    };
});

const renderKey = JSON.stringify({
    rooms: rooms || [],
    bookings: bookings || [],
    roomOrders: roomOrders || [],
    orderPaymentPreviews: staffOrderPaymentPreviews,
    itemDiscountDetails: staffItemDiscountDetails,
    bookingPhases
});



if (
    roomsLoadedOnce &&
    renderKey === lastRoomsRenderKey
) {

    return;
}


lastRoomsRenderKey =
    renderKey;

roomsLoadedOnce =
    true;

   
const openDetailsKeys = new Set(
    Array.from(
        roomsContainer.querySelectorAll(
            "details[data-staff-key]"
        )
    )
        .filter(details => details.open)
        .map(details => details.dataset.staffKey)
);


roomsContainer.replaceChildren();


    /* =====================================================
       HELPERS
    ===================================================== */

    function bookingStartDate(
        booking
    ) {

        return new Date(
            `${booking.booking_date}T${booking.start_time}`
        );
    }


    function bookingEndDate(
        booking
    ) {

        const start =
            bookingStartDate(
                booking
            );

        const end =
            new Date(
                `${booking.booking_date}T${booking.end_time}`
            );


        /*
           Jos varaus jatkuu keskiyön yli,
           loppuaika kuuluu seuraavalle päivälle.
        */

        if (end <= start) {

            end.setDate(
                end.getDate() + 1
            );
        }


        return end;
    }


    function formatBookingDate(
        booking
    ) {

        return new Date(
            `${booking.booking_date}T00:00:00`
        ).toLocaleDateString(
            "fi-FI",
            {
                weekday: "short",
                day: "numeric",
                month: "numeric"
            }
        );
    }


    function createBookingSummary(
        booking,
        labelText
    ) {

        const block =
            document.createElement(
                "div"
            );

        block.className =
            "staff-booking-summary";


        if (labelText) {

            const label =
                document.createElement(
                    "div"
                );

            label.className =
                "staff-booking-label";

            label.textContent =
                labelText;


            block.appendChild(
                label
            );
        }


        const date =
            document.createElement(
                "div"
            );

        date.className =
            "staff-booking-date";

        date.textContent =
            formatBookingDate(
                booking
            );


        const time =
            document.createElement(
                "div"
            );

        time.className =
            "staff-booking-time";

        time.textContent =
            `${booking.start_time.slice(0, 5)}–${booking.end_time.slice(0, 5)}`;


        const customer =
            document.createElement(
                "div"
            );

        customer.className =
            "staff-booking-customer";

        customer.textContent =
            booking.customer_name ||
            "Ei nimeä";


        block.appendChild(
            date
        );

        block.appendChild(
            time
        );

        block.appendChild(
            customer
        );

       

        // HUONEVARAUKSEN MAKSU

        const roomFeePaid =
            booking.payment_status === "paid";

        const roomFeeAmount = Number(
            roomFeePaid
                ? (booking.paid_amount ?? booking.total_price)
                : booking.total_price
        );

        const bookingCancelled =
            ["cancelled", "canceled"].includes(
                String(booking.status || "").toLowerCase()
            );

        if (!bookingCancelled) {

            const paymentBox =
                document.createElement("div");

            paymentBox.className =
                "room-payment-box";

            const paymentHeader =
                document.createElement("div");

            paymentHeader.className =
                "room-payment-header";

            const paymentDetails =
                document.createElement("div");

            const paymentTitle =
                document.createElement("div");

            paymentTitle.className =
                "room-payment-title";

            paymentTitle.textContent =
                "Huonemaksu";

            const paymentAmount =
                document.createElement("div");

            paymentAmount.className =
                "room-payment-amount";

            const validAmount =
                Number.isFinite(roomFeeAmount) &&
                roomFeeAmount > 0;

            const formattedAmount = validAmount
                ? roomFeeAmount.toLocaleString("fi-FI", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                  })
                : null;

            paymentAmount.textContent =
                formattedAmount
                    ? `${formattedAmount} €`
                    : "Hinta puuttuu";

            paymentDetails.append(
                paymentTitle,
                paymentAmount
            );

            const paymentStatus =
                document.createElement("div");

            paymentStatus.className =
                "room-payment-status " +
                (roomFeePaid ? "paid" : "unpaid");

            paymentStatus.textContent =
                roomFeePaid
                    ? "MAKSETTU"
                    : validAmount
                        ? "MAKSAMATTA"
                        : "HINTA PUUTTUU";

            paymentHeader.append(
                paymentDetails,
                paymentStatus
            );

            paymentBox.appendChild(paymentHeader);

            if (!roomFeePaid && validAmount) {

                const roomFeeButton =
                    document.createElement("button");

                roomFeeButton.type = "button";

                roomFeeButton.className =
                    "mark-order-delivered room-payment-btn";

                roomFeeButton.textContent =
                    "MERKITSE HUONE MAKSETUKSI";

                roomFeeButton.addEventListener(
                    "click",
                    async () => {

                        const confirmed = await window.openStaffConfirm(
                            `Onko ${formattedAmount} € huonemaksu vastaanotettu?`,
                            "Vahvista maksu"
                        );

                        if (!confirmed) {
                            return;
                        }

                        const deviceUuid =
                            localStorage.getItem(
                                STAFF_DEVICE_STORAGE_KEY
                            );

                        if (!deviceUuid) {
                            showPairingScreen();
                            return;
                        }

                        roomFeeButton.disabled = true;
                        roomFeeButton.textContent =
                            "MERKITÄÄN...";

                        try {

                            const { data, error } =
                                await staffSupabaseClient.rpc(
                                    "staff_mark_room_fee_paid",
                                    {
                                        p_device_uuid: deviceUuid,
                                        p_booking_id: Number(
                                            booking.booking_id
                                        )
                                    }
                                );

                            if (error || Number(data) !== 1) {
                                throw new Error(
                                    error?.message ||
                                    "Maksua ei voitu vahvistaa."
                                );
                            }

try {
    await loadRooms(true);
} catch (refreshError) {
    console.error(
        "Huonenäkymän päivitys epäonnistui:",
        refreshError
    );
}

                            roomFeeButton.disabled = true;
                            roomFeeButton.textContent =
                                "MAKSETTU";

                        } catch (error) {

                            console.error(
                                "Huonemaksun vahvistus epäonnistui:",
                                error
                            );

                            await showStaffNotice(
                                "Maksun tilaa ei voitu vahvistaa. " +
                                "Tarkista maksutila ennen uutta yritystä."
                            );

                            roomFeeButton.disabled = false;
                            roomFeeButton.textContent =
                                "MERKITSE HUONE MAKSETUKSI";
                        }
                    }
                );

                paymentBox.appendChild(roomFeeButton);
            }

            block.appendChild(paymentBox);
        }

        // HUONEVARAUKSEN MAKSU LOPPU



        return block;
    }


    /* =====================================================
       ROOM CARDS
    ===================================================== */

    rooms.forEach(
        (room) => {

            const roomBookings =
                bookings
                    .filter(
                        booking =>
                            Number(
                                booking.room_id
                            ) ===
                            Number(
                                room.id
                            )
                    )
                    .sort(
                        (a, b) =>
                            bookingStartDate(a) -
                            bookingStartDate(b)
                    );


            /*
               Vanhat varaukset eivät täytä
               henkilökunnan näkymää.
            */

            const relevantBookings =
                roomBookings.filter(
                    booking =>
                        bookingEndDate(
                            booking
                        ) > now
                );


            const currentBooking =
                relevantBookings.find(
                    booking => {

                        const start =
                            bookingStartDate(
                                booking
                            );

                        const end =
                            bookingEndDate(
                                booking
                            );


                        return (
                            now >= start &&
                            now < end
                        );
                    }
                ) || null;


            const futureBookings =
                relevantBookings.filter(
                    booking =>
                        bookingStartDate(
                            booking
                        ) > now
                );


            const nextBooking =
                futureBookings[0] ||
                null;


            const hiddenBookings =
                futureBookings.slice(1);

           /* UNPAID ORDERS FOR THIS ROOM */

const roomUnpaidOrders =
    roomOrders.filter(
        (order) =>
            Number(order.room_id) ===
            Number(room.id)
    );

           
/* HIDE INACTIVE ROOMS WITHOUT PENDING WORK */

if (
    room.is_active === false &&
    relevantBookings.length === 0 &&
    roomUnpaidOrders.length === 0
) {
    return;
}



const unpaidBookingsMap =
    new Map();


roomUnpaidOrders.forEach(
    (order) => {

        const bookingId =
            Number(order.booking_id);


        if (
            !unpaidBookingsMap.has(
                bookingId
            )
        ) {

            unpaidBookingsMap.set(
                bookingId,
                {
                    bookingId:
                        bookingId,

                    customerName:
                        order.customer_name ||
                        "Ei nimeä",

                    bookingDate:
                        order.booking_date,

                    startTime:
                        order.start_time,

                    endTime:
                        order.end_time,

                    items:
                        [],

                    orderIds:
                        [],

                    undeliveredOrderIds:
                        []
                }
            );
        }


        const group =
            unpaidBookingsMap.get(
                bookingId
            );

       
if (!group.orderItems) {
    group.orderItems = [];
}

group.orderItems.push({
    orderItemId: Number(order.order_item_id),
    orderId: Number(order.order_id),
    productId: Number(order.product_id),
    productName: order.product_name,
    quantity: Number(order.quantity),
    deliveredQuantity: Number(order.delivered_quantity ?? 0),
    cancelledQuantity: Number(order.cancelled_quantity ?? 0),
    unitPrice: Number(order.unit_price)
});


        group.orderIds.push(
            Number(order.order_id)
        );


        if (
            order.order_status !==
            "delivered"
        ) {

            group.undeliveredOrderIds.push(
                Number(order.order_id)
            );
        }


        const itemKey =
            `${order.product_id}-${order.unit_price}`;


        const existingItem =
            group.items.find(
                (item) =>
                    item.key === itemKey
            );


        if (existingItem) {

            existingItem.quantity +=
                Number(order.quantity);

        } else {

            group.items.push({
                key:
                    itemKey,

                productName:
                    order.product_name,

                quantity:
                    Number(order.quantity),

                unitPrice:
                    Number(order.unit_price)
            });
        }
    }
);


const unpaidBookingGroups =
    [
        ...unpaidBookingsMap.values()
    ].sort(
        (a, b) => {

            const aCurrent =
                currentBooking &&
                Number(
                    currentBooking.booking_id
                ) ===
                a.bookingId;

            const bCurrent =
                currentBooking &&
                Number(
                    currentBooking.booking_id
                ) ===
                b.bookingId;


            if (
                aCurrent &&
                !bCurrent
            ) {
                return -1;
            }


            if (
                bCurrent &&
                !aCurrent
            ) {
                return 1;
            }


            return (
                new Date(
                    `${b.bookingDate}T${b.startTime}`
                ) -
                new Date(
                    `${a.bookingDate}T${a.startTime}`
                )
            );
        }
    );

            /* CARD */

            const card =
                document.createElement(
                    "article"
                );

            card.className =
                "staff-room-card";


            /* HEADER */

            const header =
                document.createElement(
                    "div"
                );

            header.className =
                "room-card-header";


            const name =
                document.createElement(
                    "h2"
                );

            
            name.textContent =
                room.is_active === false
                    ? `${room.name} · POIS KÄYTÖSTÄ`
                    : room.name;


            const status =
                document.createElement(
                    "span"
                );


            status.className =
                "room-status";


            if (
                relevantBookings.length ===
                0
            ) {

                status.textContent =
                    "Ei tulevia varauksia";

            } else if (
                relevantBookings.length ===
                1
            ) {

                status.textContent =
                    "1 varaus";

            } else {

                status.textContent =
                    `${relevantBookings.length} varausta`;
            }


            header.appendChild(
                name
            );

            header.appendChild(
                status
            );


            /* BODY */

            const body =
                document.createElement(
                    "div"
                );

            body.className =
                "staff-room-body";


            /* ================================
               LEFT — BOOKINGS
            ================================ */

            const bookingColumn =
                document.createElement(
                    "div"
                );

            bookingColumn.className =
                "staff-room-bookings";


            if (currentBooking) {

                bookingColumn.appendChild(
                    createBookingSummary(
                        currentBooking,
                        "NYT"
                    )
                );

            } else {

                const free =
                    document.createElement(
                        "div"
                    );

                free.className =
                    "staff-room-free";

                free.textContent =
                    "Huone vapaa";


                bookingColumn.appendChild(
                    free
                );
            }


            if (nextBooking) {

                bookingColumn.appendChild(
                    createBookingSummary(
                        nextBooking,
                        "SEURAAVA"
                    )
                );
            }


            if (
                hiddenBookings.length >
                0
            ) {

                const details =
                    document.createElement(
                        "details"
                    );

                details.className =
                    "staff-more-bookings";

               
details.dataset.staffKey =
    `bookings:${room.id}`;

details.open = openDetailsKeys.has(
    details.dataset.staffKey
);



                const summary =
                    document.createElement(
                        "summary"
                    );

                summary.textContent =
                    `Muut varaukset (${hiddenBookings.length})`;


                details.appendChild(
                    summary
                );


                hiddenBookings.forEach(
                    booking => {

                        const block =
                            createBookingSummary(
                                booking,
                                ""
                            );

                        block.classList.add(
                            "compact"
                        );


                        details.appendChild(
                            block
                        );
                    }
                );


                bookingColumn.appendChild(
                    details
                );
            }


/* ================================
   RIGHT — ROOM ORDERS
================================ */

const ordersColumn =
    document.createElement(
        "div"
    );

ordersColumn.className =
    "staff-room-orders";


const ordersHeading =
    document.createElement(
        "div"
    );

ordersHeading.className =
    "staff-room-orders-heading";

ordersHeading.textContent =
    "HUONETILAUKSET";


ordersColumn.appendChild(
    ordersHeading
);


/* NO UNPAID BILLS */

if (
    unpaidBookingGroups.length === 0
) {

    const message =
        document.createElement(
            "div"
        );

    message.className =
        "staff-no-orders";

    message.textContent =
        currentBooking
            ? "Ei maksamattomia tilauksia"
            : "Ei maksamattomia laskuja";


    ordersColumn.appendChild(
        message
    );


/* UNPAID BILLS */

} else {

    unpaidBookingGroups.forEach(
        (group) => {

            const bill =
                document.createElement(
                    "section"
                );

            bill.className =
                "staff-room-order-list";


            const isCurrentBooking =
                currentBooking &&
                Number(
                    currentBooking.booking_id
                ) ===
                group.bookingId;


            const billStatus =
                document.createElement(
                    "div"
                );

            billStatus.className =
                "staff-room-orders-heading";

            billStatus.textContent =
                isCurrentBooking
                    ? "NYKYINEN ASIAKAS · MAKSAMATTA"
                    : "MAKSAMATTA";


            const customer =
                document.createElement(
                    "strong"
                );

            customer.textContent =
                group.customerName;


            const bookingTime =
                document.createElement(
                    "div"
                );

            bookingTime.className =
                "staff-booking-date";

            bookingTime.textContent =
                `${group.bookingDate} · ${group.startTime.slice(0, 5)}–${group.endTime.slice(0, 5)}`;


            bill.appendChild(
                billStatus
            );

            bill.appendChild(
                customer
            );

            bill.appendChild(
                bookingTime
            );


            let billTotal = group.orderItems.reduce(
                (sum, item) =>
                    sum + (item.quantity - item.cancelledQuantity) * item.unitPrice,
                0
            );

            const groupOrderIds = [...new Set(group.orderIds)];
            const groupPreviews = Array.isArray(staffOrderPaymentPreviews)
                ? staffOrderPaymentPreviews.filter((item) =>
                    groupOrderIds.includes(Number(item.order_id))
                )
                : [];
            const previewsComplete =
                groupPreviews.length === groupOrderIds.length &&
                groupPreviews.every((item) =>
                    item.final_amount !== null &&
                    item.original_amount !== null &&
                    Number.isFinite(Number(item.final_amount)) &&
                    Number.isFinite(Number(item.original_amount))
                );

            if (previewsComplete) {
                billTotal = groupPreviews.reduce(
                    (sum, order) => sum + Number(order.final_amount), 0
                );
            }

           
const pendingItems =
    group.orderItems.filter(
        item =>
            item.quantity -
            item.deliveredQuantity -
            item.cancelledQuantity > 0
    );

const deliveredItems =
    group.orderItems.filter(
        item => item.deliveredQuantity > 0
    );

const cancelledItems =
    group.orderItems.filter(
        item => item.cancelledQuantity > 0
    );

           
const deliveredDetails =
    document.createElement("details");

           
deliveredDetails.dataset.staffKey =
    `delivered:${room.id}:${group.bookingId}`;

deliveredDetails.open = openDetailsKeys.has(
    deliveredDetails.dataset.staffKey
);


const deliveredSummary =
    document.createElement("summary");

deliveredSummary.textContent =
    `TOIMITETUT (${deliveredItems.reduce(
        (sum, item) => sum + item.deliveredQuantity, 0
    )})`;

deliveredDetails.appendChild(deliveredSummary);


const cancelledDetails =
    document.createElement("details");

           
cancelledDetails.dataset.staffKey =
    `cancelled:${room.id}:${group.bookingId}`;

cancelledDetails.open = openDetailsKeys.has(
    cancelledDetails.dataset.staffKey
);


const cancelledSummary =
    document.createElement("summary");

cancelledSummary.textContent =
    `PERUUTETUT (${cancelledItems.reduce(
        (sum, item) => sum + item.cancelledQuantity, 0
    )})`;

cancelledDetails.appendChild(cancelledSummary);




/* GROUP PRODUCTS FOR DISPLAY */

function renderGroupedRows(
    items,
    quantityField,
    destination,
    cancelled = false
) {

    const grouped = new Map();

    items.forEach((item) => {

        const count =
            quantityField === "pending"
                ? item.quantity -
                  item.deliveredQuantity -
                  item.cancelledQuantity
                : quantityField === "delivered"
                    ? item.deliveredQuantity
                    : item.cancelledQuantity;

        if (count <= 0) {
            return;
        }

        const key =
            `${item.productId}:${item.unitPrice}`;

        if (!grouped.has(key)) {
            grouped.set(key, {
                name: item.productName,
                quantity: 0,
                unitPrice: item.unitPrice,
                orderItems: []
            });
        }

        const entry = grouped.get(key);

        entry.quantity += count;

        entry.orderItems.push({
            orderItemId: item.orderItemId,
            quantity: count
        });
    });


    grouped.forEach((item) => {

        const row =
            document.createElement("div");

        row.className =
            "staff-room-order-row";

        row.style.display = "flex";
        row.style.alignItems = "center";
        row.style.gap = "8px";


        const product =
            document.createElement("span");

        product.textContent =
            `${item.quantity} × ${item.name}`;

        product.style.flex = "1";
        product.style.minWidth = "0";


        const price =
            document.createElement("strong");

        price.textContent =
            cancelled
                ? "PERUUTETTU"
                : `${(
                    item.quantity *
                    item.unitPrice
                ).toFixed(2)} €`;

        price.style.whiteSpace = "nowrap";


        row.appendChild(product);
        row.appendChild(price);


        const actions =
            document.createElement("div");

        actions.style.display = "flex";
        actions.style.gap = "6px";
        actions.style.flexShrink = "0";


        const actionButtons = [];

        function createActionButton(
            symbol,
            label,
            color,
            action,
            needsConfirmation = false
        ) {

            const button =
                document.createElement("button");

            button.type = "button";
            button.textContent = symbol;
            button.title = label;

            button.setAttribute(
                "aria-label",
                `${label}: ${item.name}`
            );

            button.style.width = "36px";
            button.style.height = "36px";
            button.style.padding = "0";
            button.style.borderRadius = "8px";
            button.style.border =
                `1px solid ${color}`;
            button.style.background =
                "transparent";
            button.style.color = color;
            button.style.fontSize = "20px";
            button.style.cursor = "pointer";

            actionButtons.push(button);

            button.addEventListener(
                "click",
                async () => {

                    const firstAvailable =
                        item.orderItems.find(
                            entry =>
                                entry.quantity > 0
                        );

                    if (!firstAvailable) {
                        return;
                    }

                   if (needsConfirmation) {

    const confirmed = await window.openStaffConfirm(
        `${label}: ${item.name}, 1 kpl?`,
        "Vahvista"
    );

    if (!confirmed) {
        return;
    }
}

                    actionButtons.forEach(
                        b => b.disabled = true
                    );

                    try {

                        const success =
                            await action(
                                firstAvailable.orderItemId,
                                1
                            );

                        if (!success) {
                            await showStaffNotice(
                                "Toiminto epäonnistui. " +
                                "Tarkista tilauksen tila."
                            );
                        }

                    } catch (error) {

                        console.error(
                            "Product action failed:",
                            error
                        );

                        await showStaffNotice(
                            "Toiminto epäonnistui."
                        );

                    } finally {

                        actionButtons.forEach(
                            b => b.disabled = false
                        );
                    }
                }
            );

            actions.appendChild(button);
        }


        if (quantityField === "pending") {

            createActionButton(
                "✓",
                "Toimita 1 kpl",
                "#38d88a",
                deliverOrderItem
            );

            createActionButton(
                "✕",
                "Peruuta 1 kpl",
                "#ff3b75",
                cancelOrderItem,
                true
            );
        }


        if (quantityField === "cancelled") {

            createActionButton(
                "↶",
                "Kumoa peruutus 1 kpl",
                "#38d88a",
                restoreOrderItem,
                true
            );
        }


        if (actions.children.length > 0) {
            row.appendChild(actions);
        }

        if (quantityField === "delivered" && previewsComplete && staffItemDiscountDetailsLoaded) {
            // Keep a separate control per underlying order item ID.
            // Grouped rows can combine items from different orders.
            for (const entry of item.orderItems) {
                const sourceItem = group.orderItems.find(
                    x => Number(x.orderItemId) === Number(entry.orderItemId)
                );
                if (!sourceItem) continue;
                // Tuotekohtainen ja koko tilauksen alennus ovat vaihtoehtoja.
                const sourcePreview = groupPreviews.find(
                    p => Number(p.order_id) === Number(sourceItem.orderId)
                );
                if (sourcePreview?.fully_processed !== true || Number(sourcePreview.discount_percent || 0) > 0) continue;
                const discounts = staffItemDiscountDetails.filter(
                    d => Number(d.order_item_id) === Number(entry.orderItemId)
                );
                const discountedQty = discounts.reduce(
                    (sum, d) => sum + Number(d.quantity || 0), 0
                );
                const perItemRow = document.createElement("div");
                perItemRow.style.cssText =
                    "display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px 12px;flex-wrap:wrap;";
                const note = document.createElement("span");
                note.style.fontSize = "0.85rem";
                note.textContent = discountedQty > 0
                    ? staffDiscountSummary(discounts)
                    : `${sourceItem.deliveredQuantity} kpl · ei alennusta`;
                const button = document.createElement("button");
                button.type = "button";
                button.className = "mark-order-delivered";
                button.textContent = "TUOTEALENNUS";
                button.style.cssText = "width:auto;padding:8px 12px;font-size:0.8rem;";
                button.addEventListener("click", () =>
                    showStaffItemDiscountPreview(sourceItem, discounts)
                );
                perItemRow.append(note, button);
                if (!row.isConnected) destination.appendChild(row);
                destination.appendChild(perItemRow);
            }
        }
        if (!row.isConnected) destination.appendChild(row);
    });
}



/* SHOW PRODUCTS IN CORRECT SECTIONS */

renderGroupedRows(
    pendingItems,
    "pending",
    bill
);

renderGroupedRows(
    deliveredItems,
    "delivered",
    deliveredDetails
);

renderGroupedRows(
    cancelledItems,
    "cancelled",
    cancelledDetails,
    true
);



            const total =
                document.createElement(
                    "div"
                );

            total.className =
                "staff-room-order-total";


            const totalLabel =
                document.createElement(
                    "span"
                );

            totalLabel.textContent =
                "Yhteensä maksettavaa";


            const totalPrice =
                document.createElement(
                    "strong"
                );

            totalPrice.textContent =
                `${billTotal.toFixed(2)} €`;


            total.appendChild(
                totalLabel
            );

            total.appendChild(
                totalPrice
            );

           
if (deliveredItems.length > 0) {
    bill.appendChild(deliveredDetails);
}

if (cancelledItems.length > 0) {
    bill.appendChild(cancelledDetails);
}


            bill.appendChild(total);

            // Koko tilauksen alennus: näytetään vain, jos tilauksessa
            // ei ole tuotekohtaisia alennuksia. Jo annettua koko tilauksen
            // alennusta voi muuttaa tai poistaa asettamalla prosentiksi 0.
            if (previewsComplete && staffItemDiscountDetailsLoaded) {
                const sortedPreviews = [...groupPreviews].sort(
                    (a, b) => Number(a.order_id) - Number(b.order_id)
                );
                for (const orderPreview of sortedPreviews) {
                    const orderId = Number(orderPreview.order_id);
                    const hasItemDiscount = staffItemDiscountDetails.some(
                        d => Number(d.order_id) === orderId
                    );
                    if (hasItemDiscount ||
                        !(Number(orderPreview.original_amount) > 0) ||
                        orderPreview.fully_processed !== true) continue;

                    const discount = Number(orderPreview.discount_percent || 0);
                    const discountButton = document.createElement('button');
                    discountButton.type = 'button';
                    discountButton.className = 'mark-order-delivered';
                    discountButton.style.marginTop = '8px';
                    discountButton.textContent = discount > 0
                        ? `KOKO TILAUKSEN ALENNUS · −${staffPercent(discount)} % · MUOKKAA`
                        : 'KOKO TILAUKSEN ALENNUS';
                    discountButton.addEventListener('click', () =>
                        showStaffOrderDiscountDialog(orderPreview)
                    );
                    bill.appendChild(discountButton);
                }
            }

/* =====================================================
   DELIVER ALL PENDING ITEMS
===================================================== */

if (pendingItems.length > 0) {

    const deliverAllButton =
        document.createElement("button");

    deliverAllButton.type = "button";

    deliverAllButton.className =
        "mark-order-delivered";

    deliverAllButton.textContent =
        "KUITTAA KAIKKI TOIMITETUKSI";

    let batchRunning = false;

    deliverAllButton.addEventListener(
        "click",
        async () => {

            if (batchRunning) {
                return;
            }

            const confirmed = await window.openStaffConfirm(
    "Kuitataanko kaikki tämän asiakkaan " +
    "toimittamattomat tuotteet toimitetuiksi?",
    "Vahvista toimitus"
);

if (!confirmed) {
    return;
}

            batchRunning = true;
            deliverAllButton.disabled = true;
            deliverAllButton.textContent =
                "TARKISTETAAN TILAUKSET...";

            let completed = 0;
            let total = 0;
            let failure = false;

            try {

                const deviceUuid =
                    localStorage.getItem(
                        STAFF_DEVICE_STORAGE_KEY
                    );

                if (!deviceUuid) {
                    throw new Error(
                        "Henkilökuntalaitetta ei ole yhdistetty."
                    );
                }

                /* GET FRESH ITEM QUANTITIES */

                const {
                    data: latestOrders,
                    error: fetchError
                } =
                    await staffSupabaseClient.rpc(
                        "staff_get_unpaid_room_orders",
                        {
                            p_device_uuid: deviceUuid
                        }
                    );

                if (fetchError) {
                    throw fetchError;
                }

                const itemsToDeliver =
                    (latestOrders || [])
                        .filter(
                            order =>
                                Number(order.booking_id) ===
                                Number(group.bookingId)
                        )
                        .map(order => ({
                            orderItemId:
                                Number(order.order_item_id),

                            quantity:
                                Number(order.quantity) -
                                Number(order.delivered_quantity) -
                                Number(order.cancelled_quantity)
                        }))
                        .filter(
                            item => item.quantity > 0
                        );

                total = itemsToDeliver.reduce(
                    (sum, item) =>
                        sum + item.quantity,
                    0
                );

                if (total === 0) {
                    await showStaffNotice(
                        "Ei enää toimittamattomia tuotteita."
                    );
                    return;
                }

                /* DELIVER ITEMS ONE BY ONE */

                for (const item of itemsToDeliver) {

                    deliverAllButton.textContent =
                        `KUITATAAN ${completed}/${total}...`;

                    const {
                        data,
                        error
                    } =
                        await staffSupabaseClient.rpc(
                            "staff_deliver_order_item",
                            {
                                p_device_uuid:
                                    deviceUuid,

                                p_order_item_id:
                                    item.orderItemId,

                                p_quantity:
                                    item.quantity
                            }
                        );

                    if (error || data !== true) {

                        console.error(
                            "Bulk delivery failed:",
                            item.orderItemId,
                            error
                        );

                        failure = true;
                        break;
                    }

                    completed += item.quantity;
                }

                if (failure) {

                    await showStaffNotice(
                        "Kuittaus keskeytyi. " +
                        "Onnistuneita kirjauksia: " +
                        completed + "/" + total + " kpl. " +
                        "Tarkista tilanne ennen uutta yritystä."
                    );

                } else {

                    deliverAllButton.textContent =
                        "KAIKKI KUITATTU ✓";
                }

            } catch (error) {

                console.error(
                    "Bulk delivery error:",
                    error
                );

                await showStaffNotice(
                    "Kuittauksen tilaa ei voitu varmistaa. " +
                    "Tarkista toimitetut tuotteet " +
                    "ennen uutta yritystä."
                );

            } finally {

                try {
                    await loadRooms(true);
                } catch (error) {
                    console.error(
                        "Room refresh failed:",
                        error
                    );
                }

                batchRunning = false;
                deliverAllButton.disabled = false;

                deliverAllButton.textContent =
                    "KUITTAA KAIKKI TOIMITETUKSI";
            }
        }
    );

    bill.appendChild(deliverAllButton);
}


            /* PAYMENT */

            // Kokonaan peruutetulle 0,00 € tilaukselle ei näytetä
            // turhaa maksupainiketta. Peruutushistoria jää näkyviin.
            const hasChargeableOrder = previewsComplete
                ? groupPreviews.some((o) => Number(o.original_amount) > 0)
                : billTotal > 0;
            if (hasChargeableOrder) {

            const paidButton =
                document.createElement(
                    "button"
                );

            paidButton.type =
                "button";

            paidButton.className =
                "mark-order-delivered";

            paidButton.textContent =
                "MERKITSE MAKSETUKSI";

            if (previewsComplete && groupPreviews.some(
                (o) => o.fully_processed !== true
            )) {
                paidButton.disabled = true;
                paidButton.textContent = "KÄSITTELE TUOTTEET ENNEN MAKSUA";
            }

            paidButton.addEventListener(
    "click",
    async () => {

        // Verify that the displayed discounted total is still current.
        if (previewsComplete) {
            const deviceUuid = localStorage.getItem(STAFF_DEVICE_STORAGE_KEY);
            const { data: latest, error: previewError } =
                await staffSupabaseClient.rpc(
                    "staff_get_order_discount_totals",
                    { p_device_uuid: deviceUuid }
                );
            if (previewError || !Array.isArray(latest)) {
                await showStaffNotice("Maksusummaa ei voitu tarkistaa. Päivitä tilanne.");
                return;
            }
            const matching = latest.filter((item) =>
                groupOrderIds.includes(Number(item.order_id))
            );
            const freshTotal = matching.reduce(
                (sum, item) => sum + Number(item.final_amount), 0
            );
            if (matching.length !== groupOrderIds.length ||
                matching.some((item) => item.fully_processed !== true) ||
                !Number.isFinite(freshTotal) ||
                Math.abs(freshTotal - billTotal) > 0.001) {
                await showStaffNotice("Tilauksen summa on muuttunut. Päivitä lasku ennen maksua.");
                await loadRooms(true);
                return;
            }
        }

        const confirmed = await window.openStaffConfirm(
            `Merkitäänkö asiakkaan ${billTotal.toFixed(2)} € tuotetilaukset maksetuiksi?`,
            "Vahvista maksu"
        );

        if (!confirmed) {
            return;
        }

        paidButton.disabled =
            true;

                    paidButton.textContent =
                        "MERKITÄÄN...";


                    const success =
                        await markBookingPaid(
                            group.bookingId
                        );


                    if (!success) {

                        paidButton.disabled =
                            false;

                        paidButton.textContent =
                            "YRITÄ UUDELLEEN";
                    }
                }
            );


            bill.appendChild(
                paidButton
            );
            }


            ordersColumn.appendChild(
                bill
            );
        }
    );
}

            /* BUILD */

            body.appendChild(
                bookingColumn
            );

            body.appendChild(
                ordersColumn
            );


            card.appendChild(
                header
            );

            card.appendChild(
                body
            );


            roomsContainer.appendChild(
                card
            );
        }
    );
}


/* =========================================================
   START
========================================================= */



async function loadRoomRefunds() {

    const roomsContainer =
        document.getElementById("staffRooms");

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );

    if (!roomsContainer || !deviceUuid) {
        return;
    }

    let panel =
        document.getElementById("roomRefundPanel");

    if (!panel) {

        panel = document.createElement("details");
        panel.id = "roomRefundPanel";
        panel.style.marginTop = "24px";

        const heading =
            document.createElement("summary");

        heading.textContent =
            "HUONEMAKSUJEN PALAUTUKSET";

        heading.style.cursor = "pointer";
        heading.style.fontWeight = "700";
        heading.style.padding = "16px";

        const content =
            document.createElement("div");

        content.className = "room-payment-box";

        const explanation =
            document.createElement("p");

        explanation.textContent =
            "Maksetut huonevaraukset, joista voidaan vielä kirjata palautus.";

        const list =
            document.createElement("div");

        list.id = "roomRefundList";

        content.append(explanation, list);
        panel.append(heading, content);

        roomsContainer.insertAdjacentElement(
            "afterend",
            panel
        );
    }

    const list =
        document.getElementById("roomRefundList");

    list.textContent = "Ladataan...";

    const { data, error } =
        await staffSupabaseClient.rpc(
            "staff_get_refundable_room_payments_v2",
            {
                p_device_uuid: deviceUuid
            }
        );

    if (error) {
        console.error("Palautusten haku epäonnistui:", error);
        list.textContent =
            "Palautettavia maksuja ei voitu hakea.";
        return;
    }

    list.replaceChildren();

    if (!data || data.length === 0) {
        list.textContent =
            "Ei palautettavia huonemaksuja.";
        return;
    }


    // HUONEMAKSUN PALAUTUSLOMAKE

    for (const booking of data) {

        const remainingAmount =
            Number(booking.remaining_amount);

        const remainingCents =
            Math.round(remainingAmount * 100);

        if (
            !Number.isFinite(remainingAmount) ||
            remainingCents <= 0
        ) {
            continue;
        }

        const euro = (amount) =>
            Number(amount).toLocaleString("fi-FI", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });

        const row =
            document.createElement("details");

        row.className = "room-payment-box";

        row.style.marginTop = "12px";

        const heading =
            document.createElement("summary");

        heading.style.cursor = "pointer";
        heading.style.fontWeight = "700";

        heading.textContent =
            `Varaus #${booking.booking_id} — ` +
            `${booking.customer_name || "Ei nimeä"} — ` +
            `${euro(remainingAmount)} € palautettavissa` +
            (booking.is_test ? " — TESTI" : "");

        const info =
            document.createElement("p");

        const paymentDate = booking.paid_at
            ? new Date(booking.paid_at)
            : null;

        const paymentDateText =
            paymentDate && !Number.isNaN(paymentDate.getTime())
                ? new Intl.DateTimeFormat("fi-FI", {
                    timeZone: "Europe/Helsinki",
                    day: "numeric",
                    month: "numeric",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                }).format(paymentDate)
                : "Ei saatavilla";

        info.textContent =
            `Maksupäivä: ${paymentDateText} | ` +
            `Varauspäivä: ${booking.booking_date || "Ei saatavilla"} | ` +
            `${booking.room_name || "Huone"} | ` +
            `Maksettu ${euro(booking.paid_amount)} € | ` +
            `Aiemmin palautettu ${euro(booking.refunded_amount)} €`;

        const form =
            document.createElement("form");

        form.style.cssText =
            "display:flex;" +
            "flex-direction:column;" +
            "gap:12px;" +
            "margin-top:14px;";

        const amountLabel =
            document.createElement("label");

        amountLabel.textContent =
            "Palautettu summa (€)";

        const amountInput =
            document.createElement("input");

        amountInput.type = "number";
        amountInput.min = "0.01";
        amountInput.max =
            (remainingCents / 100).toFixed(2);
        amountInput.step = "0.01";
        amountInput.placeholder = "0,00";
        amountInput.required = true;

        amountInput.style.width = "100%";

        amountLabel.appendChild(amountInput);

        const reasonLabel =
            document.createElement("label");

        reasonLabel.textContent =
            "Palautuksen syy";

        const reasonInput =
            document.createElement("textarea");

        reasonInput.rows = 2;
        reasonInput.maxLength = 500;
        reasonInput.required = true;

        reasonInput.placeholder =
            "Esim. asiakkaan varauksen peruutus";

        reasonInput.style.width = "100%";

        reasonLabel.appendChild(reasonInput);

        const notice =
            document.createElement("p");

        notice.textContent =
            "Kirjaa vain jo toteutunut palautus. " +
            "Tämä toiminto ei siirrä rahaa asiakkaalle.";

        notice.style.fontSize = "0.85rem";

        const button =
            document.createElement("button");

        button.type = "submit";

        button.className =
            "mark-order-delivered room-payment-btn";

        button.textContent =
            "KIRJAA PALAUTUS";

        const message =
            document.createElement("div");

        form.append(
            amountLabel,
            reasonLabel,
            notice,
            button,
            message
        );

        form.addEventListener(
            "submit",
            async (event) => {

                event.preventDefault();

                const amount =
                    Number(amountInput.value);

                const cents =
                    Math.round(amount * 100);

                const reason =
                    reasonInput.value.trim();

                if (
                    !Number.isFinite(amount) ||
                    cents < 1 ||
                    cents > remainingCents ||
                    Math.abs(amount * 100 - cents) > 0.00001
                ) {
                    message.textContent =
                        "Tarkista palautettava summa.";
                    return;
                }

                if (!reason) {
                    message.textContent =
                        "Kirjoita palautuksen syy.";
                    return;
                }

                const confirmed = await window.openStaffConfirm(
                    `Kirjataanko ${euro(cents / 100)} € ` +
                    `palautetuksi varauksesta #${booking.booking_id}? ` +
                    "Vahvista vain, jos palautus on tehty " +
                    "tai kyseessä on testivaraus.",
                    "Vahvista palautus"
                );

                if (!confirmed) return;

                button.disabled = true;
                button.textContent = "TALLENNETAAN...";
                message.textContent = "";

                try {

                    const { data: refundId, error } =
                        await staffSupabaseClient.rpc(
                            "staff_record_room_refund",
                            {
                                p_device_uuid: deviceUuid,
                                p_booking_id:
                                    Number(booking.booking_id),
                                p_amount: cents / 100,
                                p_reason: reason
                            }
                        );

                    if (
                        error ||
                        refundId === null ||
                        refundId === undefined
                    ) {
                        throw new Error(
                            error?.message ||
                            "Palautuksen kirjaus epäonnistui."
                        );
                    }

                    await showStaffNotice(
                        "Palautus kirjattu onnistuneesti."
                    );

                    await loadRoomRefunds();

                } catch (error) {

                    console.error(
                        "Palautuksen tallennus epäonnistui:",
                        error
                    );

                    message.textContent =
                        "Tallennus epäonnistui. " +
                        "Tarkista palautushistoria ennen uutta yritystä.";

                } finally {

                    button.disabled = false;
                    button.textContent =
                        "KIRJAA PALAUTUS";
                }
            }
        );

        row.append(
            heading,
            info,
            form
        );

        list.appendChild(row);
    }

    // HUONEMAKSUN PALAUTUSLOMAKE LOPPU

}

loadRooms();
loadRoomRefunds();


/* AUTOMATIC REFRESH */

let staffRefreshRunning = false;

setInterval(async () => {

    if (
        staffRefreshRunning ||
        document.hidden ||
        document.querySelector(
            "#staffRooms button:disabled"
        )
    ) {
        return;
    }

    staffRefreshRunning = true;

    try {
        await loadRooms();
        await loadServiceCalls();
    } catch (error) {
        console.error(
            "Staff automatic refresh failed:",
            error
        );
    } finally {
        staffRefreshRunning = false;
    }

}, 5000);


/* =========================================================
   STOCK MOVEMENTS
========================================================= */

const stockProduct =
    document.getElementById(
        "stockProduct"
    );

const stockMovementType =
    document.getElementById(
        "stockMovementType"
    );

const stockQuantity =
    document.getElementById(
        "stockQuantity"
    );

const stockNote =
    document.getElementById(
        "stockNote"
    );

const saveStockMovementButton =
    document.getElementById(
        "saveStockMovement"
    );

const stockMessage =
    document.getElementById(
        "stockMessage"
    );


/* =========================================================
   LOAD PRODUCTS
========================================================= */

async function loadStockProducts() {

    if (!stockProduct) {
        return;
    }


    const {
        data,
        error
    } =
        await staffSupabaseClient
            .from(
                "customer_products"
            )
            .select(
                "id, name_fi, category, available"
            )
            .order(
                "name_fi",
                {
                    ascending: true
                }
            );


    if (error) {

        console.error(
            "Could not load stock products:",
            error
        );

        return;
    }


    stockProduct.innerHTML = `
        <option value="">
            Valitse tuote
        </option>
    `;


    (data || []).forEach(
        (product) => {

            const option =
                document.createElement(
                    "option"
                );


            option.value =
                product.id;


            option.textContent =
                product.available
                    ? product.name_fi
                    : `${product.name_fi} (ei myynnissä)`;


            stockProduct.appendChild(
                option
            );

        }
    );
}


/* =========================================================
   SAVE STOCK MOVEMENT
========================================================= */

async function saveStockMovement() {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    if (!deviceUuid) {

        showPairingScreen();
        return;
    }


    const productId =
        Number(
            stockProduct.value
        );


    const quantity =
        Number(
            stockQuantity.value
        );


    const movementType =
        stockMovementType.value;


    const note =
        stockNote.value.trim();


    if (!productId) {

        stockMessage.hidden =
            false;

        stockMessage.textContent =
            "Valitse tuote.";

        return;
    }


    if (
        !Number.isInteger(quantity) ||
        quantity < 1
    ) {

        stockMessage.hidden =
            false;

        stockMessage.textContent =
            "Määrän täytyy olla vähintään 1.";

        return;
    }


    saveStockMovementButton.disabled =
        true;


    stockMessage.hidden =
        false;

    stockMessage.textContent =
        "Tallennetaan...";


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "staff_log_stock_movement",
            {
                p_device_uuid:
                    deviceUuid,

                p_product_id:
                    productId,

                p_quantity:
                    quantity,

                p_movement_type:
                    movementType,

                p_note:
                    note || null
            }
        );


    saveStockMovementButton.disabled =
        false;


    if (error) {

        console.error(
            "Could not save stock movement:",
            error
        );


        if (
            error.message
                ?.toLowerCase()
                .includes(
                    "unauthorized staff device"
                )
        ) {

            localStorage.removeItem(
                STAFF_DEVICE_STORAGE_KEY
            );

            showPairingScreen();

            return;
        }


        stockMessage.textContent =
            "Tallennus epäonnistui.";

        return;
    }


    stockMessage.textContent =
        "Poistuma kirjattu ✓";


    stockProduct.value =
        "";

    stockMovementType.value =
        "waste";

    stockQuantity.value =
        "1";

    stockNote.value =
        "";


    setTimeout(
        () => {

            stockMessage.hidden =
                true;

        },
        3000
    );
}


saveStockMovementButton
    ?.addEventListener(
        "click",
        saveStockMovement
    );


loadStockProducts();


/* =========================================================
   STAFF — SERVICE CALLS
========================================================= */

let serviceCallPanel = null;

let lastServiceCallsRenderKey =
    null;


function createServiceCallPanel() {

    if (serviceCallPanel) {
        return;
    }


    serviceCallPanel =
        document.createElement(
            "section"
        );


    serviceCallPanel.id =
        "serviceCallPanel";

    serviceCallPanel.className =
        "service-call-panel";

    serviceCallPanel.hidden =
        true;


    const staffIntro =
        document.querySelector(
            ".staff-intro"
        );


    if (staffIntro) {

        staffIntro.insertAdjacentElement(
            "afterend",
            serviceCallPanel
        );

    } else if (staffApp) {

        staffApp.prepend(
            serviceCallPanel
        );
    }
}


/* =========================================================
   LOAD OPEN SERVICE CALLS
========================================================= */

async function loadServiceCalls() {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    if (!deviceUuid) {
        return;
    }


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "staff_get_service_calls",
            {
                p_device_uuid:
                    deviceUuid
            }
        );


    if (error) {

        console.error(
            "Could not load service calls:",
            error
        );


        if (
            error.message
                ?.toLowerCase()
                .includes(
                    "unauthorized staff device"
                )
        ) {

            localStorage.removeItem(
                STAFF_DEVICE_STORAGE_KEY
            );

            showPairingScreen();
        }


        return;
    }


    renderServiceCalls(
        data || []
    );
}


/* =========================================================
   RENDER CALLS
========================================================= */

function renderServiceCalls(calls) {

    createServiceCallPanel();


    if (!serviceCallPanel) {
        return;
    }


    const renderKey =
        JSON.stringify(
            (calls || [])
                .map(
                    call => ({
                        call_id:
                            Number(call.call_id),

                        room_name:
                            call.room_name,

                        created_at:
                            call.created_at
                    })
                )
                .sort(
                    (a, b) =>
                        a.call_id -
                        b.call_id
                )
        );


    if (
        renderKey ===
        lastServiceCallsRenderKey
    ) {

        return;
    }


    lastServiceCallsRenderKey =
        renderKey;


    serviceCallPanel.replaceChildren();


    if (calls.length === 0) {

        serviceCallPanel.hidden =
            true;

        return;
    }


    serviceCallPanel.hidden =
        false;


    calls.forEach(
        (call) => {

            const card =
                document.createElement(
                    "article"
                );


            card.className =
                "service-call-card";


            const info =
                document.createElement(
                    "div"
                );


            info.className =
                "service-call-info";


            const label =
                document.createElement(
                    "div"
                );


            label.className =
                "service-call-label";

            label.textContent =
                "HENKILÖKUNTAKUTSU";


            const title =
                document.createElement(
                    "strong"
                );


            title.className =
                "service-call-title";

            title.textContent =
                call.room_name;


            const time =
                document.createElement(
                    "span"
                );


            time.className =
                "service-call-time";


            time.textContent =
                new Date(
                    call.created_at
                ).toLocaleTimeString(
                    "fi-FI",
                    {
                        hour: "2-digit",
                        minute: "2-digit"
                    }
                );


            const button =
                document.createElement(
                    "button"
                );


            button.type =
                "button";

            button.className =
                "resolve-service-call";

            button.textContent =
                "KUITTAA HOIDETUKSI";


            button.addEventListener(
    "click",
    async () => {

        const confirmed = await window.openStaffConfirm(
            "Merkitäänkö henkilökuntakutsu hoidetuksi?",
            "Kuittaa hoidetuksi"
        );

        if (!confirmed) {
            return;
        }

        button.disabled =
            true;

        button.textContent =
            "Kuitataan...";


                    const success =
                        await resolveServiceCall(
                            call.call_id
                        );


                    if (!success) {

                        button.disabled =
                            false;

                        button.textContent =
                            "YRITÄ UUDELLEEN";
                    }

                }
            );


            info.appendChild(
                label
            );

            info.appendChild(
                title
            );

            info.appendChild(
                time
            );


            card.appendChild(
                info
            );

            card.appendChild(
                button
            );


            serviceCallPanel.appendChild(
                card
            );

        }
    );
}


/* =========================================================
   RESOLVE CALL
========================================================= */

async function resolveServiceCall(
    callId
) {

    const deviceUuid =
        localStorage.getItem(
            STAFF_DEVICE_STORAGE_KEY
        );


    if (!deviceUuid) {
        return false;
    }


    const {
        data,
        error
    } =
        await staffSupabaseClient.rpc(
            "staff_resolve_service_call",
            {
                p_device_uuid:
                    deviceUuid,

                p_call_id:
                    callId
            }
        );


    if (
        error ||
        data !== true
    ) {

        console.error(
            "Could not resolve service call:",
            error
        );

        return false;
    }


    await loadServiceCalls();

    return true;
}


/* =========================================================
   SERVICE CALL POLLING
========================================================= */

createServiceCallPanel();

loadServiceCalls();


/*
setInterval(
    loadServiceCalls,
    3000
);
*/
