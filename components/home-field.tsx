import { DEFAULT_SEASON } from '@/api/utils/seasons'
import { FieldFrame } from '@/components/field/FieldFrame'
import { webTransition } from '@/components/shared/motion'
import { useTheme } from '@/components/shared/theme'
import { Feather } from '@expo/vector-icons'
import { useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

export function HomeField({ wide }: { wide: boolean }) {
  const { c, isDark } = useTheme()
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState(false)
  if (Platform.OS !== 'web') return null

  const dismiss = () => {
    setOpen(false)
    requestAnimationFrame(() => document.getElementById('home-field-open')?.focus())
  }

  return (
    <View style={[styles.section, wide && styles.sideBySide, { borderColor: c.border, backgroundColor: c.bgSubtle }]}>
      <View style={styles.copy}>
        <Text accessibilityRole="header" aria-level={2} style={[styles.title, { color: c.text }]}>See the field in 3D</Text>
        <Text style={[styles.detail, { color: c.textMuted }]}>
          Turn the current season’s field around. To see recorded scoring overlaid on it, open a posted match from its event page.
        </Text>
        <Pressable nativeID="home-field-open" accessibilityRole="button" accessibilityLabel="Open field viewer" aria-haspopup="dialog"
          onPress={() => setOpen(true)} onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
          style={[styles.open, webTransition('background-color'), hover && { backgroundColor: c.rowHover }]}>
          <Text style={[styles.buttonText, { color: c.accentText }]}>Open field viewer</Text>
          <Feather name="arrow-right" size={14} color={c.accentText} aria-hidden />
        </Pressable>
      </View>
      {wide && <View aria-hidden accessible={false} pointerEvents="none" style={styles.diagram}>
        <Svg width={248} height={131} viewBox="0 0 248 131">
          <Path d="m4 86 105-64 135 39L138 124Z" fill={isDark ? '#303950' : '#e8eeff'} stroke={isDark ? '#6883b6' : '#8798bf'} strokeWidth={1.4} />
          <Path d="m25 73 135 39M46 60l135 39M67 48l135 39M88 35l135 39M31 94l105-64M58 102l105-64M85 109l105-64m-78 72 105-64"
            fill="none" stroke={isDark ? '#6883b6' : '#8798bf'} strokeOpacity={0.58} />
          <Path d="m4 86 42-26 54 16-42 26Z" fill={c.accent} fillOpacity={0.22} />
          <Path d="m244 61-42 26-54-16 42-26Z" fill={c.danger} fillOpacity={0.17} />
          <Path d="m109 22 0-14 135 39v14M4 86V72L109 8M138 124v-14l106-63M4 72l134 38" fill="none" stroke={isDark ? '#92a7d1' : '#6f84ae'} strokeOpacity={0.64} />
        </Svg>
      </View>}
      <Modal visible={open} transparent animationType="none" onRequestClose={dismiss}
        onShow={() => document.getElementById('home-field-close')?.focus()}>
        <View style={[styles.scrim, { backgroundColor: c.overlay }]}>
          <View role="dialog" accessibilityLabel="Season field viewer" aria-modal style={[styles.modal, { backgroundColor: c.raised, borderColor: c.border }]}>
            <View style={[styles.modalHeader, { borderColor: c.border }]}>
              <Text accessibilityRole="header" aria-level={2} style={[styles.modalTitle, { color: c.text }]}>Season field viewer</Text>
              <Pressable nativeID="home-field-close" accessibilityRole="button" accessibilityLabel="Close field viewer" onPress={dismiss} style={styles.close}>
                <Feather name="x" size={18} color={c.text} aria-hidden />
              </Pressable>
            </View>
            {open && <ScrollView style={styles.scroller} contentContainerStyle={styles.viewer}>
              <FieldFrame context="layout" seasonYear={DEFAULT_SEASON} title="Current season 3D field" />
            </ScrollView>}
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { borderWidth: 1, borderRadius: 9, padding: 18, marginTop: 26, gap: 12 },
  sideBySide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24 },
  copy: { flexShrink: 1, gap: 6 },
  title: { fontSize: 22, fontWeight: '700', lineHeight: 28 },
  detail: { fontSize: 14, lineHeight: 21, maxWidth: 395 },
  open: { minHeight: 44, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, borderRadius: 6, paddingHorizontal: 7, marginLeft: -7 },
  buttonText: { fontSize: 14, fontWeight: '700' },
  diagram: { flexShrink: 0 },
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  modal: { width: '100%', maxWidth: 930, maxHeight: '92%', borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  modalHeader: { minHeight: 50, paddingHorizontal: 13, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  scroller: { flexShrink: 1 },
  viewer: { flexGrow: 1 },
})
