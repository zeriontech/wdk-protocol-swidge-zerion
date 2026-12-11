# Description

Describe the change and its user-visible effect.

## Motivation and context

Explain the problem this solves and link the related issue, if any.

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Verification

- [ ] `npm run lint`
- [ ] `npm test` (or `npm run test:coverage`)
- [ ] `npm run test:types` (the declarations in `types/` are hand-written: update them with any API or JSDoc change)
- [ ] `npm run test:packed` / `npm run test:bare` for packaging or runtime changes (needs `ZERION_API_KEY` and `LIVE_QUOTE_ADDRESS`)
- [ ] `npm run test:live` for Zerion API changes (needs `ZERION_API_KEY`; quotes only unless `LIVE_WRITE=1`)
- [ ] README, CHANGELOG and examples updated where needed
