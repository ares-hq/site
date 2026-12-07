import { ScrollView, StyleSheet, Text, View } from "react-native"
// Components
import Analytics from "./left_sidebar/analytics"
import Platforms from "./left_sidebar/platforms"
import Scouting from "./left_sidebar/scouting"
// Context & API
import { useDarkMode } from "@/context/DarkModeContext"
import Home from "./left_sidebar/home"

// Types
type SidebarProps = {
  onNavigate?: (destination: string) => void
}

export default function SettingsStyleSidebar({ onNavigate }: SidebarProps) {
  const { isDarkMode } = useDarkMode()

  // Theme colors
  const colors = {
    backgroundColor: isDarkMode ? "rgba(42, 42, 42, 1)" : "#fff",
    borderColor: isDarkMode ? "#4B5563" : "#e5e7eb",
    footerColor: isDarkMode ? "#777" : "#aaa",
  }

  // Don't show loading if we have userProfile data or if user is not logged in
  return (
    <View role="navigation" aria-label="Main navigation" style={[styles.container, { borderColor: colors.borderColor, backgroundColor: colors.backgroundColor }]}>
      <ScrollView showsVerticalScrollIndicator={false}>

        {/* Sidebar Content */}
        <Home onNavigate={onNavigate} />
        {/* <View style={[styles.separator, { backgroundColor: isDarkMode ? "rgba(71, 85, 105, 0.3)" : "#f3f4f6" }]} /> */}
        <Analytics onNavigate={onNavigate} />
        <Scouting onNavigate={onNavigate} />
        <Platforms onNavigate={onNavigate} />
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: colors.footerColor }]}>
          Ares dashboard
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    flex: 1,
    paddingTop: 13,
    justifyContent: "space-between",
    borderRightWidth: 1,
  },
  separator: {
    height: 1,
    marginHorizontal: 10,
    marginBottom: 8,
    marginTop: 8,
  },
  footer: {
    paddingVertical: 18,
    alignItems: "center",
  },
  footerText: {
    fontSize: 13,
  },
})