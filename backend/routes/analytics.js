router.post("/", auth, async (req, res) => {

    const analytics = new Analytics({
        userId: req.user.id,
        event: req.body.event,
        page: req.body.page,
        details: req.body.details
    });

    await analytics.save();

    res.json({ success: true });

});