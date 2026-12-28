import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import BottomNavigation from '@mui/material/BottomNavigation'
import BottomNavigationAction from '@mui/material/BottomNavigationAction'
import Collapse from '@mui/material/Collapse'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import ListSubheader from '@mui/material/ListSubheader'
import Paper from '@mui/material/Paper'
import DescriptionIcon from '@mui/icons-material/Description'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import ExpandLess from '@mui/icons-material/ExpandLess'
import ExpandMore from '@mui/icons-material/ExpandMore'
import HistoryIcon from '@mui/icons-material/History'
import MenuIcon from '@mui/icons-material/Menu'
import PaymentsIcon from '@mui/icons-material/Payments'
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined'

import {
  implementedNavigationPaths,
  filterVisibleNavigationItems,
  primaryNavigationItems,
  secondaryNavigationItems,
} from '../../services/layoutes/Navigation.js'

const MENU_VALUE = 'menu'
const MENU_LABEL = 'Lainnya'

// Item yang tampil langsung di bottom nav (sesuai urutan); sisanya masuk ke "Lainnya".
const bottomNavItemIds = ['frp', 'rp', 'history']

const bottomNavIcons = {
  frp: <DescriptionOutlinedIcon />,
  rp: <PaymentsOutlinedIcon />,
  history: <HistoryIcon />,
}

const bottomNavActiveIcons = {
  frp: <DescriptionIcon />,
  rp: <PaymentsIcon />,
}

// Sama dengan warna header mobile (lihat TemplateComponents.css).
const ACTIVE_COLOR = 'var(--mobile-header-blue)'

const bottomNavSx = {
  height: 58,
  bgcolor: '#fff',
  '& .MuiBottomNavigationAction-root': {
    position: 'relative',
    minWidth: 0,
    px: 0.25,
    gap: '3px',
    color: '#6b7789',
    '& .MuiSvgIcon-root': { fontSize: 22 },
    // Ukuran label dibuat tetap agar tab tidak bergeser saat aktif.
    '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': {
      fontFamily: 'inherit',
      fontSize: 11,
      fontWeight: 500,
      lineHeight: 1.3,
      whiteSpace: 'nowrap',
    },
    '&.Mui-selected': {
      color: ACTIVE_COLOR,
      '& .MuiBottomNavigationAction-label.Mui-selected': { fontWeight: 700 },
      '&::before': {
        content: '""',
        position: 'absolute',
        top: -1,
        left: 0,
        right: 0,
        height: '2px',
        bgcolor: ACTIVE_COLOR,
      },
    },
    '&.Mui-focusVisible': { bgcolor: 'rgba(52, 73, 104, 0.08)' },
  },
}

const drawerPaperSx = {
  borderTopLeftRadius: 12,
  borderTopRightRadius: 12,
  maxHeight: '80dvh',
  pb: 'env(safe-area-inset-bottom)',
  '& .MuiListSubheader-root': {
    color: 'var(--text)',
    fontFamily: 'inherit',
    fontSize: 16,
    fontWeight: 700,
  },
  '& .MuiListItemText-primary': { fontFamily: 'inherit', fontSize: 14 },
  '& .MuiListItemIcon-root': { color: '#6b7789' },
  '& .MuiListItemButton-root.Mui-selected': {
    color: ACTIVE_COLOR,
    bgcolor: 'rgba(52, 73, 104, 0.08)',
    '&:hover': { bgcolor: 'rgba(52, 73, 104, 0.12)' },
    '& .MuiListItemIcon-root': { color: ACTIVE_COLOR },
    '& .MuiListItemText-primary': { fontWeight: 600 },
  },
}

const normalizePath = (path) => (path ?? '').toString().replace(/\/+$/, '').toLowerCase()

function hasActiveDescendant(item, currentPath) {
  return item.children?.some((child) =>
    child.children?.length
      ? hasActiveDescendant(child, currentPath)
      : normalizePath(child.href) === currentPath,
  ) ?? false
}

function isItemActive(item, currentPath) {
  return item.children?.length
    ? hasActiveDescendant(item, currentPath)
    : normalizePath(item.href) === currentPath
}

function BottomNavMobile({ activePath = '', userRole = '', currentUser = null }) {
  const navigate = useNavigate()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  // Isi drawer: "Lainnya" atau id grup di bottom nav (mis. History).
  const [menuContentId, setMenuContentId] = useState(MENU_VALUE)
  const [expandedGroups, setExpandedGroups] = useState({})
  const currentPath = normalizePath(activePath)

  const visibleItems = useMemo(
    () => filterVisibleNavigationItems(primaryNavigationItems, userRole, currentUser),
    [userRole, currentUser],
  )
  const navItems = bottomNavItemIds.flatMap(
    (id) => visibleItems.find((item) => item.id === id) ?? [],
  )
  const otherItems = visibleItems.filter((item) => !bottomNavItemIds.includes(item.id))

  const activeNavItem = navItems.find((item) => isItemActive(item, currentPath))
  const isMenuActive = otherItems.some((item) => isItemActive(item, currentPath))
  const value = activeNavItem?.id ?? (isMenuActive ? MENU_VALUE : false)

  const selectedGroup = navItems.find((item) => item.id === menuContentId)

  const goTo = (item) => {
    setIsMenuOpen(false)

    if (item.external && item.href) {
      window.location.assign(item.href)
      return
    }

    if (!item.href || !implementedNavigationPaths.includes(item.href)) return
    if (normalizePath(item.href) !== currentPath) navigate(item.href)
  }

  const openMenu = (contentId) => {
    setMenuContentId(contentId)
    setIsMenuOpen(true)
  }

  const handleChange = (_event, nextValue) => {
    if (nextValue === MENU_VALUE) {
      openMenu(MENU_VALUE)
      return
    }

    const item = navItems.find((navItem) => navItem.id === nextValue)
    if (!item) return

    // Grup dengan satu submenu langsung dibuka tanpa drawer.
    if (item.children?.length > 1) openMenu(item.id)
    else goTo(item.children?.[0] ?? item)
  }

  const toggleGroup = (id) => {
    setExpandedGroups((current) => ({ ...current, [id]: !(current[id] ?? false) }))
  }

  const renderMenuItems = (items, depth = 0) =>
    items.map((item) => {
      const hasChildren = item.children?.length > 0
      const isActive = isItemActive(item, currentPath)
      const isExpanded = expandedGroups[item.id] ?? isActive
      const Icon = item.icon

      return (
        <div key={item.id}>
          <ListItemButton
            selected={!hasChildren && isActive}
            onClick={() => (hasChildren ? toggleGroup(item.id) : goTo(item))}
            sx={{ pl: 2 + depth * 2 }}
          >
            {Icon ? (
              <ListItemIcon sx={{ minWidth: 36 }}>
                <Icon size={20} />
              </ListItemIcon>
            ) : null}
            <ListItemText
              primary={item.label}
              inset={!Icon && depth > 0}
              slotProps={{ primary: { fontWeight: isActive ? 600 : 400 } }}
            />
            {hasChildren ? isExpanded ? <ExpandLess /> : <ExpandMore /> : null}
          </ListItemButton>

          {hasChildren ? (
            <Collapse in={isExpanded} timeout="auto" unmountOnExit>
              <List disablePadding>{renderMenuItems(item.children, depth + 1)}</List>
            </Collapse>
          ) : null}
        </div>
      )
    })

  return (
    <>
      <Paper
        component="nav"
        aria-label="Mobile navigation"
        elevation={0}
        sx={{
          flexShrink: 0,
          zIndex: 20,
          borderRadius: 0,
          borderTop: '1px solid #dce2ea',
          fontFamily: 'inherit',
          pb: 'env(safe-area-inset-bottom)',
        }}
      >
        <BottomNavigation
          showLabels
          value={value}
          onChange={handleChange}
          sx={bottomNavSx}
        >
          {navItems.map((item) => (
            <BottomNavigationAction
              key={item.id}
              value={item.id}
              label={item.label}
              icon={
                (item.id === value ? bottomNavActiveIcons[item.id] : null) ??
                bottomNavIcons[item.id] ?? <DescriptionOutlinedIcon />
              }
            />
          ))}
          <BottomNavigationAction value={MENU_VALUE} label={MENU_LABEL} icon={<MenuIcon />} />
        </BottomNavigation>
      </Paper>

      <Drawer
        anchor="bottom"
        open={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        slotProps={{
          paper: {
            sx: drawerPaperSx,
          },
        }}
      >
        <List
          subheader={
            <ListSubheader>
              {selectedGroup?.label ?? MENU_LABEL}
            </ListSubheader>
          }
        >
          {renderMenuItems(selectedGroup?.children ?? otherItems)}
        </List>
        {selectedGroup ? null : (
          <>
            <Divider />
            <List>{renderMenuItems(secondaryNavigationItems)}</List>
          </>
        )}
      </Drawer>
    </>
  )
}

export default BottomNavMobile
