## Summary

Describe what this pull request changes and why.

## Related Issue

Closes #(issue)

## Type of Change

- [ ] Bug fix
- [ ] New feature or adapter
- [ ] Documentation / AEO content
- [ ] Security or infrastructure hardening

## Checklist

- [ ] Ran `pnpm turbo run build --ui=stream` followed by `pnpm turbo run typecheck test --ui=stream`
- [ ] Preserved Human-in-the-Loop Approval Queue and SSRF (`safePublicFetch`) boundaries
- [ ] Avoided leaking secrets or adding Node-only imports to client bundles
