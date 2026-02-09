# SVG NFT Assembler

Desktop application for assembling SVG images into unique NFT collections with guaranteed color uniqueness.

## Features

- Load and organize SVG layers by category (main, page1-6)
- Automatic color detection from filenames
- Generate up to 5,040 unique NFT combinations (7! permutations)
- Visual canvas for manual composition
- Export collections with metadata
- Built-in validation to prevent duplicate NFTs

## Installation

```bash
npm install
```

## Usage

```bash
npm start
```

Or with developer tools:

```bash
npm run dev
```

## File Naming Convention

SVG files must follow these naming patterns for color detection:

- Single letter codes: `page1r.svg`, `page1_b.svg`, `main-g.svg`
- Full color names: `page1red.svg`, `page1_blue.svg`, `main-green.svg`
- Supported colors: red (r), green (g), blue (b), cyan (c), magenta (m), yellow (y), grey

## NFT Generation

Each category (main, page1-6) needs exactly 7 SVG files, one for each color. The app generates all possible permutations where:
- Each NFT uses all 7 colors exactly once
- No color repeats within a single NFT
- All 5,040 combinations are unique

## Recent Bug Fixes

- Added pre-generation validation to ensure each category has exactly 7 unique colors
- Enhanced permutation uniqueness verification
- Improved debugging output for color detection issues
- Added detailed console logging for generation process

## License

MIT
