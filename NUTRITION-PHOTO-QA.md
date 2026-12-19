# Nutrition photo recognition QA

Status: not validated on real meal photos. No client photos or health records are stored in this repository.

The bundled model identifies broad food families; it does not identify exact ingredients or weigh a portion. The client must choose a CIQUAL food and confirm every quantity before the journal write is enabled.

## Safe test set

Use only test meals photographed by the tester or images with explicit permission. Keep the image and the reference labels locally; do not include names, faces, location data, health details, or client identifiers.

For each image, record:

- Device, browser, and date.
- Reference food families and CIQUAL entries chosen by the tester.
- Families suggested by the model, including false positives and missed foods.
- Whether the suggested portion was reasonable after manual weighing.
- Whether the client could correct, remove, and add items before confirming.
- Whether the app remained usable after model load or inference failure.

Test single-item and mixed meals, low-light and overhead images, non-food objects, and unsupported dishes. Treat confidence and pixel area as model signals, not as a probability of correct ingredients or gram weight.

## Acceptance

- No photo is saved to Firestore by photo recognition.
- No meal entry is saved until every row has a CIQUAL item, a valid gram quantity, and an explicit confirmation.
- Manual entry remains available if the model or its remote runtime library cannot load.
- Record observed errors and avoid describing the model as accurate until the sample set has been reviewed by a human.
