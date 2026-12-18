import { devs } from './devs'
import type { View } from './index'
import { repliesView } from './replies'
import { todo } from './todo'
import { usage } from './usage'

/** The pane's dropdown, in order. Add a new view here. */
export const VIEWS: View[] = [usage, devs, repliesView, todo]
