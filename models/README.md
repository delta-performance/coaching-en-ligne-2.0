# Local food segmentation model

`mobile_food_segmenter_v1.tflite` is Google's Mobile Food Segmenter V1, distributed from the public Kaggle model `google/mobile-food-segmenter-v1`.

- Model license: Apache License 2.0 (model card)
- Model source: https://www.kaggle.com/models/google/mobile-food-segmenter-v1
- Labels: 26 broad food groups, not ingredient-level recognition
- TFLite input: RGB 513x513, `uint8` pixels in the 0..255 range
- This model is an approximate aid only; it does not determine gram weights.

The app runs inference on the selected photo in the browser. The photo is not uploaded for recognition.
