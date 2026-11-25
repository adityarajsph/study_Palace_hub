# FRONTEND ARCHITECTURE

[Documentation index](README.md) ? Source audit: 2026-11-21

The public route group composes the shared Navbar/Footer. Homepage readers feed HomePageRenderer. Client editors reuse renderers for previews. Gallery separates server-only card loading from client preview transformation. Responsive behavior requires viewport tests; classes alone are not verification.

Canonical detail/source: [COMPONENT_MAP.md](../COMPONENT_MAP.md).
