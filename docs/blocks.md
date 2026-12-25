# Programming in 3D Scratch

Choose **Code** in the top bar. Click the stage or a sprite to see its scripts. The stage can use shared data, events and voxel coordinates. A sprite also has motion, costumes, collision sensing and local directions.

![Bee scripts beside the live island](code.png)

## First experiments

Run Pinebrook Island with the green flag. Fox walks a square while Bee follows a circular path. Each switches costumes independently.

- Select Fox before starting. Change the repeat count from 5 to 8. Watch the new path.
- Press **Space** while the project runs to send a bee clone into the sky. Each clone flaps its wings, climbs and deletes itself. Press Space several times. The clone ID determines which way each bee drifts.
- Press **B** to build an oak staircase. Stop, choose **Keep**, then press **Ctrl Z** to undo all of the changes together.
- Try **Follow sprite** with Bee selected. Start the project, then expand the stage to play full screen.

To make your own script, drag a green flag block from Events onto the canvas. Snap a **forever** block under it. Put **move forward 1 steps** and **wait 4 frames** inside. Press the flag. Try turning 90° after each move.

## Editing and playback

Click a stack to try it alone. Click a reporter on the canvas to read its starting value. A round reporter fits in a value socket. A hexagonal reporter supplies a condition. Drag a block back to the palette to remove it. Zoom with the wheel over the canvas, drag the divider to resize, and double-click the divider to reset it.

| Control | Effect |
|---|---|
| Green flag | Start all flag stacks on a new copy of the edited world |
| Red square | Freeze the current result and remove clones |
| Restore or Esc | Discard the preview |
| Keep | Keep changes to every backdrop, the final backdrop selection and original sprite poses as one undoable edit |
| Save | Download a project, including detached stacks and their layout |

Keyboard and click events stay active while the project runs, even if the flag scripts have finished. Return to editing with **Restore** or **Keep** before saving. Variables, lists, timers and clones exist only during a run.

## Coordinates and orientation

Coordinates start at zero. Y is height. A fresh sprite faces −Z with its roof pointing +Y. **Move** uses the sprite's own axes. **Change x by** always uses the stage axes. A step is one voxel. Fractional coordinates round to the nearest cell. Costumes and list items count from 1.

Turn changes heading, tilt changes pitch, and roll rotates the roof around the forward direction. Each turn is 90°. The two direction reporters always describe perpendicular axes. Pointing keeps the roof direction when possible. Pointing straight up or down tilts the sprite. A conflicting roof in the combined block is ignored. Moves and rotations that would leave the stage have no effect.

Overlapping occupied cells count as touching, including for hidden sprites. Adjacent faces alone do not. A multi-step move tests only the destination. Use single steps and the nearby voxel reporter to inspect a path.

## Backdrops

In Build, select **Stage** and create a second backdrop. Rename it **Winter**. In Code, try **when space key pressed** with **next backdrop** underneath. Add **when backdrop switches to Winter** to a sprite and attach **next costume**. Start the project and press Space.

**Switch backdrop to** accepts a menu selection or a reporter. Numbers count from 1. Text matches a name first, ignoring case and surrounding spaces. Numeric text also works as an index when no name matches. **Next backdrop** wraps around. **Backdrop number / name** reports the current selection. Switching to the current or an unavailable backdrop does nothing.

Switching changes the terrain immediately. Sprites, clones, variables, lists and running scripts continue. Each backdrop remembers its voxel edits when you switch away and back. Rename a backdrop to update its matching menus and event hats. Computed names still come from your scripts.

## Voxels

**Here** means the sprite origin. Forward, up and the other relative locations refer to the adjacent cell along that local axis. The stage and sprite scripts can also read and write absolute coordinates. Only stage cells are returned by voxel reporters. Air and out-of-bounds reads return 0. Writes outside the stage or with invalid material IDs do nothing. Select material 0 to erase. **Stamp costume** copies the sprite's occupied cells into the world.

**Fill box** takes two opposite corners in either order. Both corners are included. For example, filling from (4, 2, 4) to (7, 2, 9) makes a floor 4 cells wide and 6 deep. Give the corners different heights for a solid box. Only cells inside the current backdrop change. Use material 0 to clear a region. A fill runs as one command.

## Data, events and My Blocks

- Use the same typed name and scope to refer to a variable or list. Global data is shared. Local data belongs to one target. New variables read as 0 and lists start empty.
- Broadcast a message to run matching receive stacks. Broadcast and wait resumes after the receivers finish. Names are case-insensitive.
- Choose **myself** or a named sprite as the clone source. A clone shares costumes and scripts, copies the current pose and local data, and then changes independently. The original reports clone ID 0. Clones receive increasing positive IDs within a run. Sprite references use names, so keep names distinct and check references after renaming.
- Drag **define** from My Blocks, type a procedure name and attach commands underneath. Use **input A** and **input B** within that definition. Drag **run** into a script on the same target, enter the matching name and supply the values. Unused inputs are harmless.
- Check **run without frame advancement** on a definition to finish loops in the same frame. For example, a procedure can build a row of 100 voxels before the next draw. Nested calls inherit the setting. The caller resumes its own timing when the procedure returns.
- Trigonometric functions use degrees. Invalid arithmetic results, including division by zero, become 0.

## Timing and limits

The simulation advances in 30 ticks per second. The first frame is 1 and the timer starts at zero. Every runnable script gets a turn in registration order. Stage flag stacks start first, followed by sprites in project order. Later scripts see earlier writes within the same tick.

By default each loop yields at the end of each iteration. A wait of 1 frame resumes on the next tick. A wait of 1 second resumes 30 ticks later. Explicit waits, an unsatisfied wait-until and broadcast-and-wait with pending receivers still suspend a fast procedure. New clone, backdrop and broadcast handlers begin on the next tick. Repeated triggers of the same hat in one tick coalesce. A fresh trigger restarts an existing invocation. Drawing may skip intermediate states on slower machines. The player skips long backlogs after a suspended tab.

Fast execution is bounded so an endless loop can yield to other scripts. Each stack normally gets 128 instruction advances per tick. Fast procedures can use up to 32,768 extra advances per stack from a shared allowance of 65,536 per tick. Heavy voxel work and event dispatch can also pause a stack at a block boundary. It resumes on a later tick.

The runtime allows 300 live clones, 2,048 concurrent stacks, 32 nested procedure calls, 10,000 entries per list and 1,024 characters per value. Project import limits each target to 3,000 blocks, 1,000 stacks, 300 blocks per sequence and 48 nesting levels. The block editor also counts shadow blocks toward its workspace limit. Project metadata is limited to 4 MiB. The file stores a validated set of instructions, with no imported JavaScript.
