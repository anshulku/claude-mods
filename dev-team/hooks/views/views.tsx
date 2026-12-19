import type { View } from './index'
import { todo } from './todo'
import { usage } from './usage'

/** The pane's tabs, in order. Add a new view here. */
export const VIEWS: View[] = [usage, todo]
