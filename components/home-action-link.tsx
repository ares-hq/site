import { webTransition } from '@/components/shared/motion'
import { useTheme } from '@/components/shared/theme'
import { Feather } from '@expo/vector-icons'
import { Link, type Href } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'

/** Standalone home-page actions: recognizable by their shape and arrow, not color alone. */
export function HomeActionLink({ href, label, external = false }: { href: Href; label: string; external?: boolean }) {
  const { c } = useTheme()
  const [hover, setHover] = useState(false)
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={label}
        onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
        style={StyleSheet.flatten([styles.action, webTransition('background-color'),
          hover && { backgroundColor: c.rowHover }])}>
        <Text style={[styles.label, { color: c.accentText }]}>{label}</Text>
        <Feather aria-hidden name={external ? 'arrow-up-right' : 'arrow-right'} size={14} color={c.accentText} />
      </Pressable>
    </Link>
  )
}

const styles = StyleSheet.create({
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 7, marginLeft: -7, borderRadius: 6 },
  label: { fontSize: 14, fontWeight: '700', lineHeight: 20, flexShrink: 1 },
})
