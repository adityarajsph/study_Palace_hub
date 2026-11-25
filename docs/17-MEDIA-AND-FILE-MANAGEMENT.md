# MEDIA AND FILE MANAGEMENT

[Documentation index](README.md) ? Source audit: 2026-11-21

cms_media holds metadata. Public local files use public/uploads/cms; originals use storage/cms-private outside the public tree. S3 separates cms/ from cms-private/ and requires a private-original policy. UUID keys and path checks constrain stored targets. Media supports images and PDFs, metadata editing and reference-guarded deletion. Album deletion preserves shared media records/files.

Canonical detail/source: [lib/cms/storage.ts](../lib/cms/storage.ts).
