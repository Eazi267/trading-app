import { useSettings } from '../context/SettingsContext.jsx'

// The site's logo mark: the uploaded logo image when the admin set one, otherwise the icon. Name and logo are both
// editable in Business Settings → Site logo and icon.
export default function BrandMark({ size = 18 }) {
  const { brand } = useSettings()
  return brand.logoImageDataUrl
    ? <img src={brand.logoImageDataUrl} alt="" style={{ width: size, height: size, objectFit: 'contain' }} />
    : <brand.LogoIcon size={size} />
}
