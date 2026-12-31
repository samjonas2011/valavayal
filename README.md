# Vala Vayal

> **Status:** ongoing. Features and commands may change.

A precision farming engine and simulator. It models a field as a grid, then works out where water and nutrients are needed instead of treating every plant the same.

## What it does

- **Field model:** turns a crop and field size into a rectangular plantation matrix
- **Water accounting:** compares blanket irrigation with irrigating only cells below a soil moisture threshold (default 0.30)
- **Nutrients:** splits NPK in a 3:2:1 ratio
- **Planning:** plans routes (travelling salesman) and schedules tasks (critical path method)
- **Season simulation:** uses reference evapotranspiration (ET₀)
- **Prediction:** a classifier estimates whether a cell will be dry in 6 hours
- **3D view:** shows terrain and the simulation in the browser

## Project layout

| Path | Contents |
|---|---|
| `packages/core` | Farming math engine |
| `packages/sim` | 3D simulator (Vite, Three.js, Leaflet) |
| `packages/db` | SQLite storage for fields, runs and models |
| `packages/ml` | Data generation and model training |
| `packages/desktop` | Tauri desktop app |
| `tools/cli` | Command line interface |

## Getting started

You need [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io).

```bash
git clone https://github.com/samjonas2011/valavayal.git
cd valavayal
pnpm install
```

Start the 3D simulator, then open the address it prints:

```bash
pnpm --filter @valavayal/sim dev
```

## Command line

```bash
pnpm valavayal run --days 7 --save
pnpm valavayal field save --name north --crop Tomato --acres 1
pnpm valavayal field list
pnpm valavayal history
```

## Machine learning

Training needs Python 3.12 or newer and [uv](https://docs.astral.sh/uv/).

```bash
pnpm ml:train
pnpm valavayal run --ml
```

The included metrics report a random forest with an F1 score of 0.88 on 1,881 rows of **simulated data**. It has not been validated on a real field.

## Desktop app

The desktop build targets Windows and needs the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```bash
pnpm --filter @valavayal/desktop build
```

## Development

```bash
pnpm test
pnpm build
pnpm lint
```

## Note

Results come from a model and simulation. They are not farming advice, and savings will differ in a real field.
