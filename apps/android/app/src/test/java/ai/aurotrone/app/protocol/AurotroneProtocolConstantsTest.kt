package ai.o.app.protocol

import org.junit.Assert.assertTrue
import org.junit.Test

class OProtocolConstantsTest {
  @Test
  fun generatedCapabilitiesAreUniqueProtocolIds() {
    val values = OCapability.entries.map { it.rawValue }

    assertTrue(values.isNotEmpty())
    assertTrue(values.all { it.isNotBlank() && "." !in it })
    assertTrue(values.size == values.toSet().size)
  }

  @Test
  fun generatedCommandGroupsMatchTheirNamespaces() {
    val groups =
      listOf(
        OCameraCommand.NamespacePrefix to OCameraCommand.entries.map { it.rawValue },
        OSmsCommand.NamespacePrefix to OSmsCommand.entries.map { it.rawValue },
        OTalkCommand.NamespacePrefix to OTalkCommand.entries.map { it.rawValue },
        OLocationCommand.NamespacePrefix to OLocationCommand.entries.map { it.rawValue },
        ODeviceCommand.NamespacePrefix to ODeviceCommand.entries.map { it.rawValue },
        ONotificationsCommand.NamespacePrefix to ONotificationsCommand.entries.map { it.rawValue },
        OSystemCommand.NamespacePrefix to OSystemCommand.entries.map { it.rawValue },
        OPhotosCommand.NamespacePrefix to OPhotosCommand.entries.map { it.rawValue },
        OContactsCommand.NamespacePrefix to OContactsCommand.entries.map { it.rawValue },
        OCalendarCommand.NamespacePrefix to OCalendarCommand.entries.map { it.rawValue },
        OMotionCommand.NamespacePrefix to OMotionCommand.entries.map { it.rawValue },
        OCallLogCommand.NamespacePrefix to OCallLogCommand.entries.map { it.rawValue },
      )

    val commands = groups.flatMap { (prefix, values) -> values.onEach { assertTrue(it.startsWith(prefix)) } }
    assertTrue(commands.size == commands.toSet().size)
  }
}
