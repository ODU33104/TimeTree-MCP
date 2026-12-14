/**
 * Tools served by the remote Worker: every TimeTree tool, without the ones that only make
 * sense next to a local install. Imports each tool module directly so the Worker bundle
 * leaves out the Google OAuth loopback server (node:http, node:net) and the local vault.
 *
 * Left out: check_connection (reports git/extension update steps), the Calendar Bridge
 * preview and ICS export, and the Google Calendar tools (local loopback OAuth only).
 */

import type { TimeTreeAPIClient } from '../client/api.js';
import { createSearchAcrossCalendarsTool, createFindAvailableSlotsTool, createDetectEventConflictsTool } from '../tools/ux-read-tools.js';
import { createCreateCalendarTool, createGetCurrentUserTool, createListCalendarsTool } from '../tools/calendar-tools.js';
import {
  createCreateVirtualMemberTool,
  createDeleteVirtualMemberTool,
  createGetCalendarLabelsTool,
  createGetCalendarMembersTool,
  createGetCalendarVirtualMembersTool,
  createUpdateCalendarLabelsTool,
  createUpdateVirtualMemberTool,
} from '../tools/calendar-metadata-tools.js';
import {
  createAddEventCommentTool,
  createDeleteEventCommentTool,
  createGetEventCommentImageTool,
  createListEventCommentsTool,
  createUpdateEventCommentTool,
} from '../tools/comment-tools.js';
import { createCopyEventTool, createCreateEventTool, createUpdateEventTool, createDeleteEventTool } from '../tools/event-crud-tools.js';
import { createDeleteEventOccurrenceTool, createUpdateEventOccurrenceTool } from '../tools/recurring-event-tools.js';
import { createGetEventsTool, createGetUpdatedEventsTool } from '../tools/event-tools.js';
import { createGetHolidaysTool } from '../tools/holiday-tools.js';
import { createGetRecentActivityTool } from '../tools/activity-tools.js';
import { createCreateMemoTool, createDeleteMemoTool, createListMemosTool, createUpdateMemoTool } from '../tools/memo-tools.js';

export function registerRemoteTools(apiClient: TimeTreeAPIClient) {
  return [
    createListCalendarsTool(apiClient),
    createCreateCalendarTool(apiClient),
    createGetCurrentUserTool(apiClient),
    createGetEventsTool(apiClient),
    createSearchAcrossCalendarsTool(apiClient),
    createFindAvailableSlotsTool(apiClient),
    createDetectEventConflictsTool(apiClient),
    createGetUpdatedEventsTool(apiClient),
    createCreateEventTool(apiClient),
    createUpdateEventTool(apiClient),
    createDeleteEventTool(apiClient),
    createUpdateEventOccurrenceTool(apiClient),
    createDeleteEventOccurrenceTool(apiClient),
    createCopyEventTool(apiClient),
    createListMemosTool(apiClient),
    createCreateMemoTool(apiClient),
    createUpdateMemoTool(apiClient),
    createDeleteMemoTool(apiClient),
    createAddEventCommentTool(apiClient),
    createListEventCommentsTool(apiClient),
    createGetEventCommentImageTool(apiClient),
    createUpdateEventCommentTool(apiClient),
    createDeleteEventCommentTool(apiClient),
    createGetCalendarLabelsTool(apiClient),
    createUpdateCalendarLabelsTool(apiClient),
    createGetCalendarMembersTool(apiClient),
    createGetCalendarVirtualMembersTool(apiClient),
    createCreateVirtualMemberTool(apiClient),
    createUpdateVirtualMemberTool(apiClient),
    createDeleteVirtualMemberTool(apiClient),
    createGetHolidaysTool(apiClient),
    createGetRecentActivityTool(apiClient),
  ];
}
