package com.xtri.sisu

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.*
import org.junit.Test

class InboxTest {
    @Test fun inviteOnlyOnFirstOrdinaryLaunchWithPushSupport() {
        assertTrue(shouldInvite(firstLaunch = true, available = true, wantsPush = false, openingAlert = false))
        assertFalse(shouldInvite(false, true, false, false))
        assertFalse(shouldInvite(true, false, false, false))
        assertFalse(shouldInvite(true, true, true, false))
        assertFalse(shouldInvite(true, true, false, true))
    }
    @Test fun parseAndOpenMatchingEdition() {
        val item = Bulletin.from(mapOf("event_id" to "cut:1", "title" to "Cortes", "targets" to "10:41:20271,19:686:20272,0:1:20271,4:1:20273"))!!
        assertEquals(Topic.Course, item.group)
        assertEquals(listOf(AlertTarget(10,41,20271), AlertTarget(19,686,20272)), item.targets)
        assertEquals(listOf(AlertTarget(10)), AlertTarget.parse(null, 10))
        assertNull(Bulletin.from(emptyMap()))
    }
    @Test fun readStatusAndDeduplicationSurviveReopening() {
        val item = Bulletin.release(4)
        val saved = Json.encodeToString(listOf(item.copy(read = true)))
        val restored = Json.decodeFromString<List<Bulletin>>(saved).receiving(item)
        assertTrue(restored.single().read)
        assertTrue(restored.single().body.contains("4 medalhas"))
    }
    @Test fun boundedInboxAndStableTimestamp() {
        val items = (0..102).fold(emptyList<Bulletin>()) { list, n -> list.receiving(Bulletin("$n", "a", "b", Topic.Sisu, n.toLong())) }
        assertEquals(100, items.size)
        assertEquals(102L, items.first().date)
    }
}
