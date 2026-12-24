# Test on our own photos from Tal Moreeb

24 December 2026, on the live app, with `scripts/own-photos-test.mjs`.

- **The photos:** 27 of the photos we took at Tal Moreeb in December 2026. The list was fixed before any result: every photo taken from outside our car, on the dune, with two or more vehicles on the sand and at least one plate big enough to have been read. No photo was added, swapped or dropped afterwards.
- **Privacy:** the test used covered copies. Every readable plate, name, phone number and face was covered, the camera data was removed, and one car in each photo got a made-up plate. The test uploads were deleted afterwards.
- **The test:** one driver per photo types that plate, a colour and a model, a photographer accepts and uploads the photo, and the app decides.

| | Right car | Wrong car | Held back | Cars erased | Erased cars that left a visible mark |
|---|---|---|---|---|---|
| Run 1 (job of 23 Dec) | 19 | **0** | 8 | 303 | On the slope: 44 of 88. In the 5 photos looking down at the car park, the parked cars were erased one by one and the car park came out smeared |
| Run 2 (after the fixes) | 18 | **0** | 9 | 101 | 29 of 101 |

"Held back" means the app could not prove which car was the driver's, so the photo is not shown. In most of these the plate is under 20 pixels wide after the phone shrinks the photo.

What was fixed between the runs (`worker/erase.py`): the shadow a car throws to its side now goes with it; a car park far behind the climb is left as it is; cars that stand close together are filled in as one; nothing is copied from the driver's own car; and the outlines are worked out about 25 times faster. The matching of the car was not changed. A first version of the fix was stopped after 18 uploads because two photos came out worse in our own check; its uploads were deleted and are not counted.

Marks were counted by eye on enlarged crops of every erased car. Eight of the 29 are in one photo (6595), with a row of cars in front of posts and fences.

| Photo | Driver's car | Run 1 | Run 2 | Erased in run 2 | Marks in run 2 |
|---|---|---|---|---|---|
| 6539 | White Jeep Wrangler | right | right | 2 | 0 |
| 6540 | Brown Land Cruiser | right | right | 3 | 2 |
| 6541 | Grey Denza B5 | right | right | 8 | 5 |
| 6542 | Brown Land Cruiser | right | right | 1 | 1 |
| 6547 | Black Jeep Wrangler | right | right | 3 | 1 |
| 6550 | White Ram TRX | right | held |  |  |
| 6565 | White Nissan Patrol | held | held |  |  |
| 6566 | White Nissan Patrol | held | held |  |  |
| 6567 | Grey FJ Cruiser | held | held |  |  |
| 6568 | Black Ram pickup | held | held |  |  |
| 6572 | White Nissan Patrol | right | right | 15 | 1 |
| 6577 | White Lexus LX | right | right | 1 | 1 |
| 6578 | White Lexus LX | right | right | 1 | 0 |
| 6579 | Grey Denza B5 | right | right | 11 | 1 |
| 6581 | Silver Nissan Patrol | right | right | 6 | 1 |
| 6582 | Black Nissan Patrol | held | held |  |  |
| 6584 | White FJ Cruiser | right | right | 1 | 0 |
| 6585 | White Nissan Patrol | right | right | 4 | 0 |
| 6586 | White FJ Cruiser | right | right | 3 | 0 |
| 6587 | Grey Jeep Wrangler | right | right | 6 | 1 |
| 6588 | Black Land Cruiser | right | right | 10 | 2 |
| 6589 | Black Nissan Patrol | right | right | 7 | 2 |
| 6590 | Beige Land Cruiser pickup | right | right | 8 | 3 |
| 6592 | White Land Cruiser | held | held |  |  |
| 6593 | White Land Cruiser | held | held |  |  |
| 6594 | White Land Cruiser | held | held |  |  |
| 6595 | White Land Cruiser | right | right | 11 | 8 |
