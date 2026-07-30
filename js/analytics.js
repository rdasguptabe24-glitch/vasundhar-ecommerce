async function track(event, details = {}) {

    await fetch(API_BASE_URL + "/analytics", {

        method: "POST",

        headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + localStorage.getItem("token")
        },

        body: JSON.stringify({
            event,
            page: window.location.pathname,
            details
        })

    });

}