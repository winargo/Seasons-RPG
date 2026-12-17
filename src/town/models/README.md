# Your own 3D models

Save a model here and it replaces the sample building. No code changes are needed.

| File name | Used for |
| --- | --- |
| `farm.glb` | The farm at every level |
| `farm-3.glb` | The farm from level 3 up |

Names: `hall`, `farm`, `sawmill`, `gate`, `forge`, `lantern`, `wall`, `kitchen`, `store`.

When you export from Blender, choose **glTF Binary (.glb)** and:

- Stand the building on the ground, with its middle at 0, 0, 0.
- Face the front towards -Y in Blender. That is +Z, towards the camera, in the game.
- 1 Blender metre is 1 unit. A villager is 1.5 units tall. The town hall is about 7 wide and 7 tall.
- Aim for under 5,000 triangles and one small texture, 512 by 512 or less, so phones stay smooth.
- Leave out cameras, lights and Draco compression.
- A part named `spin` turns around its own axis, like the windmill's sails.

If a model is the wrong size, change `size` for that building in `../layout.json`, or use Bigger and Smaller at `?arrange`.

Free models that allow commercial use without credit (CC0) include [KayKit Medieval Hexagon](https://kaylousberg.itch.io/kaykit-medieval-hexagon). They are small, so expect a `size` of about 3. Check the licence on the page before you use a pack.
