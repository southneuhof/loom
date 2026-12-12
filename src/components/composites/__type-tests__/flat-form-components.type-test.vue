<script setup lang="ts">
import { z } from 'zod/v4'
import { defineForm } from '../../../forms/defineForm'
import type { FormProps } from '../../../forms/props'
import DialogForm from '../DialogForm.vue'
import Form from '../../core/Form.vue'

const schema = z.object({ name: z.string() })
type Input = z.input<typeof schema>
type Output = z.output<typeof schema>
const formProps: FormProps<Input, Output, string> = {
  schema,
  fields: { name: { renderer: 'text' } },
  submit: async ({ name }) => name,
}

const options = [{ id: 'north', name: 'North' }]
const table = { columns: { name: {} } }
const load = () => ({ data: options })
const relationProps = { table, pick: 'id', view: 'name' } as const
const lookupForm = defineForm({
  schema: z.object({
    regionId: z.string(),
    officeId: z.string().nullish(),
    teamId: z.string().nullish(),
    capacity: z.number(),
  }),
  fields: {
    regionId: { renderer: 'lookup', props: { ...relationProps, source: { key: 'regions', load } } },
    officeId: { renderer: 'lookup', props: { ...relationProps, load } },
    teamId: { renderer: 'lookup', props: { ...relationProps, data: options } },
    capacity: { renderer: 'number', props: { min: 0, max: 100, step: 1 } },
  },
  submit: async ({ regionId }) => regionId,
})
</script>

<template>
  <!-- @vue-expect-error Form does not accept a nested form prop. -->
  <Form v-bind="formProps" :form="formProps" />
  <!-- @vue-expect-error DialogForm does not accept a nested form prop. -->
  <DialogForm v-bind="formProps" :form="formProps" title="Create user" />
  <Form v-bind="formProps">
    <template #actions="actions">{{ actions.postWriteError?.message }}</template>
  </Form>
  <DialogForm v-bind="formProps" title="Create user">
    <template #actions="actions">{{ actions.postWriteError?.message }}</template>
  </DialogForm>
  <DialogForm v-bind="lookupForm" title="Set capacity" />
</template>
