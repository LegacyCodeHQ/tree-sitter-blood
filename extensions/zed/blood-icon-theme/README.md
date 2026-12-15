# Blood Icon Theme for Zed

Zed's default file icons with the [Blood](https://github.com/anomalyco/blood)
drop for `.blood` files, in a dark and a light variant. Choose **Zed (Default)
with Blood** or **Zed (Default) with Blood Light** with **icon theme selector:
toggle**.

Zed only shows icons from the selected icon theme, so `icon_themes/blood.json`
copies the default theme's suffix list from Zed's source and adds `blood`; Zed
takes the icons for the other files from its default theme. Zed draws
icon-theme images in their own colors, so each variant uses the muted icon gray
of Zed's One themes.

## Development

```sh
bun run sync-icon-theme   # regenerate icon_themes/blood.json for the pinned Zed commit
bun run test
```

In Zed's Extensions view, choose **Install Dev Extension** and select this
directory.
