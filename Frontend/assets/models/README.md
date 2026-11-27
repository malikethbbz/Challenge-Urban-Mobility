# 3D models

Models for the simulation, made in Blender and exported as Wavefront OBJ
(one `.obj` file with the shape and one `.mtl` file with the colors).

## Folders

| Folder            | What goes in it                                          |
|-------------------|----------------------------------------------------------|
| `cars/`           | Car bodies (one file per car type) and their wheels      |
| `buildings/`      | Building variations                                      |
| `traffic_lights/` | Traffic light models                                     |
| `props/`          | Other details: street lamps, benches, signs...           |

The empty `.gitkeep` files only exist so Git keeps the empty folders.
They can be deleted once a folder has a model in it.

## Rules so the models fit the simulation

- **Scale:** 1 Blender unit = 1 cell of the city grid.
  - Car: about 0.8 long, 0.45 wide, 0.4 tall.
  - Building: footprint up to 1 x 1 (0.8 x 0.8 leaves a gap between buildings), any height.
  - Traffic light: fits inside one cell, lamp around 1.2 to 1.6 high.
- **Origin:** at the bottom center of the object, so it sits on the floor when placed on a cell.
- **Direction:** cars face Blender's **+X** (red arrow). Up is Blender's +Z as usual.
- **Wheels:** a separate file, with the origin at the center of the wheel and the axle
  along Blender's **Y** (green arrow), so each wheel can be turned with its own matrix.
- **Colors:** use materials with a base color (no image textures for now).

## Blender export settings

`File > Export > Wavefront (.obj)`

- Limit to: **Selected Only** (export one model at a time)
- Forward Axis: **-Z**, Up Axis: **Y** (the defaults)
- Geometry: **Apply Modifiers**, **Normals** and **Triangulated Mesh** checked
- Materials: **Export** checked (creates the `.mtl` next to the `.obj`)

## File names

lowercase with underscores, numbered when there are variations:

    cars/car_sedan.obj, cars/car_sedan.mtl, cars/car_sedan_wheel.obj
    buildings/building_01.obj, buildings/building_01.mtl
    traffic_lights/traffic_light_01.obj, traffic_lights/traffic_light_01.mtl

Note: the OBJ loader (`libs/obj_loader.ts`) still has to be completed before
these models can be shown in the simulation.
