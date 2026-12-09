<script setup lang="ts">
import { FormView, useResourceRuntime } from '@southneuhof/loom'
import Form from '../../core/Form.vue'
import DialogForm from '../DialogForm.vue'
import { pinForm, pins as resource } from '../../../renderers/__type-tests__/field-binding.type-test'

const pins = resource.bind(useResourceRuntime())
</script>

<template>
  <Form v-bind="pinForm" />
  <Form v-bind="pins.update({ id: 'harbor' }).form.resolve({ id: 'harbor' })" />
  <FormView v-bind="pins.update({ id: 'harbor' })">
    <template #input:location="{ setValue }">
      <button type="button" @click="setValue(null)">Clear</button>
    </template>
  </FormView>
  <DialogForm v-bind="pinForm" />
</template>
