package net.quasar.client.hud;

import net.fabricmc.fabric.api.client.rendering.v1.HudRenderCallback;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.render.RenderTickCounter;
import net.minecraft.text.Text;
import net.minecraft.util.math.BlockPos;
import net.quasar.client.Modules;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;

/**
 * Renders the optional info HUD in the top-left. Everything shown here is
 * client-side information the player already has — no gameplay advantage.
 */
public class QuasarHud implements HudRenderCallback {
    private static final int ACCENT = 0xFFA855F7; // Quasar purple
    private static final int WHITE = 0xFFFFFFFF;
    private static final int MUTED = 0xFF9AA0AC;
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("HH:mm");

    @Override
    public void onHudRender(DrawContext ctx, RenderTickCounter tickCounter) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null || mc.options.hudHidden || mc.currentScreen != null) {
            return;
        }

        int x = 4;
        int y = 4;
        final int line = 11;

        // Small "QUASAR" tag so the HUD is branded.
        ctx.drawTextWithShadow(mc.textRenderer, Text.literal("QUASAR"), x, y, ACCENT);
        y += line + 1;

        if (Modules.showFps) {
            ctx.drawTextWithShadow(mc.textRenderer, Text.literal(mc.getCurrentFps() + " fps"), x, y, WHITE);
            y += line;
        }
        if (Modules.showCoords) {
            BlockPos p = mc.player.getBlockPos();
            String xyz = p.getX() + ", " + p.getY() + ", " + p.getZ();
            ctx.drawTextWithShadow(mc.textRenderer, Text.literal(xyz), x, y, WHITE);
            y += line;
        }
        if (Modules.showDirection) {
            ctx.drawTextWithShadow(mc.textRenderer, Text.literal(facing(mc)), x, y, MUTED);
            y += line;
        }
        if (Modules.showClock) {
            ctx.drawTextWithShadow(mc.textRenderer, Text.literal(LocalTime.now().format(CLOCK)), x, y, MUTED);
            y += line;
        }
    }

    private static String facing(MinecraftClient mc) {
        return switch (mc.player.getHorizontalFacing()) {
            case NORTH -> "Facing North (-Z)";
            case SOUTH -> "Facing South (+Z)";
            case EAST -> "Facing East (+X)";
            case WEST -> "Facing West (-X)";
            default -> "Facing —";
        };
    }
}
