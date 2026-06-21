package net.quasar.client;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.HudRenderCallback;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import net.minecraft.util.Identifier;
import net.quasar.client.hud.QuasarHud;
import net.quasar.client.ui.QuasarScreen;
import org.lwjgl.glfw.GLFW;

/**
 * Quasar Client — a clean, themed utility client. No cheats: just a HUD and a
 * quick-settings menu. The menu opens on Right Shift.
 */
public class QuasarClient implements ClientModInitializer {
    public static final String MOD_ID = "quasar";

    private static KeyBinding openMenuKey;

    @Override
    public void onInitializeClient() {
        // Bind the menu to Right Shift (unbound by default in vanilla).
        KeyBinding.Category category = KeyBinding.Category.create(Identifier.of(MOD_ID, "main"));
        openMenuKey = KeyBindingHelper.registerKeyBinding(new KeyBinding(
                "key.quasar.open_menu",
                InputUtil.Type.KEYSYM,
                GLFW.GLFW_KEY_RIGHT_SHIFT,
                category
        ));

        // Open the menu when the key is pressed during gameplay.
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            while (openMenuKey.wasPressed()) {
                if (client.currentScreen == null) {
                    client.setScreen(new QuasarScreen());
                }
            }
        });

        // Draw the (toggleable) info HUD.
        HudRenderCallback.EVENT.register(new QuasarHud());
    }
}
